import { generateElevation } from "./openai-generator";
import { validateDrawing } from "./claude-validator";
import { getGenerationPrompt, getValidationPrompt } from "./prompts";
import { Dimensions, ViewType, ViewResult, SSEEvent } from "./types";

export async function processView(
  view: ViewType,
  productImageBytes: Buffer,
  productName: string,
  dimensions: Dimensions,
  maxIterations: number,
  onEvent: (event: SSEEvent) => void,
  humanFeedback?: string
): Promise<ViewResult> {
  let corrections: string[] | undefined;
  let lastImageBase64 = "";
  let lastValidation = {
    passed: false,
    labelsFound: [],
    issues: ["Not yet validated"],
    missingDimensions: [],
  } as ViewResult["validation"];

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    // Generate
    onEvent({
      view,
      status: "generating",
      iteration,
      maxIterations,
    });

    const prompt = getGenerationPrompt(
      view,
      productName,
      dimensions,
      corrections,
      humanFeedback
    );

    try {
      lastImageBase64 = await generateElevation(productImageBytes, prompt);
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : "Unknown generation error";
      onEvent({ view, status: "error", iteration, error: errorMsg });
      return {
        view,
        imageBase64: lastImageBase64,
        validation: lastValidation,
        iterations: iteration,
      };
    }

    // Validate
    onEvent({
      view,
      status: "validating",
      iteration,
      maxIterations,
    });

    const validationPrompt = getValidationPrompt(
      productName,
      dimensions,
      view,
      humanFeedback
    );

    try {
      lastValidation = await validateDrawing(lastImageBase64, validationPrompt);
    } catch (err) {
      const errorMsg =
        err instanceof Error ? err.message : "Unknown validation error";
      onEvent({ view, status: "error", iteration, error: errorMsg });
      return {
        view,
        imageBase64: lastImageBase64,
        validation: lastValidation,
        iterations: iteration,
      };
    }

    if (lastValidation.passed) {
      onEvent({
        view,
        status: "complete",
        image: lastImageBase64,
        validation: lastValidation,
        iterations: iteration,
      });
      return {
        view,
        imageBase64: lastImageBase64,
        validation: lastValidation,
        iterations: iteration,
      };
    }

    // Not passed — prepare corrections for next iteration
    onEvent({
      view,
      status: "issues_found",
      iteration,
      maxIterations,
      issues: [
        ...lastValidation.issues,
        ...lastValidation.missingDimensions.map((d) => `Missing dimension: ${d}`),
      ],
    });

    corrections = [
      ...lastValidation.issues,
      ...lastValidation.missingDimensions.map(
        (d) => `The dimension "${d}" was missing — it MUST be labeled in the drawing`
      ),
    ];
  }

  // Max iterations reached without passing
  onEvent({
    view,
    status: "complete",
    image: lastImageBase64,
    validation: lastValidation,
    iterations: maxIterations,
  });

  return {
    view,
    imageBase64: lastImageBase64,
    validation: lastValidation,
    iterations: maxIterations,
  };
}
