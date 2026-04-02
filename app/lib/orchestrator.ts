import { generateElevation } from "./openai-generator";
import { validateDrawing } from "./claude-validator";
import { getGenerationPrompt, getValidationPrompt } from "./prompts";
import { Dimensions, ViewType, ViewResult, SSEEvent, StyleSpec } from "./types";

export async function processView(
  view: ViewType,
  productImageBytes: Buffer,
  productName: string,
  dimensions: Dimensions,
  maxIterations: number,
  onEvent: (event: SSEEvent) => void,
  humanFeedback?: string,
  crossValidationCorrections?: string[],
  styleSpec?: StyleSpec,
  _approvedViews?: Record<string, ViewResult>
): Promise<ViewResult> {
  // Issue 15: Maintain running correction history across all iterations
  const correctionHistory: { iteration: number; issues: string[] }[] = [];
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
      undefined, // single corrections param unused when history provided
      humanFeedback,
      correctionHistory.length > 0 ? correctionHistory : undefined,
      crossValidationCorrections,
      styleSpec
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
      const { result, rawResponse } = await validateDrawing(lastImageBase64, validationPrompt);
      lastValidation = result;

      // Emit debug log entry
      onEvent({
        view,
        status: "debug_log",
        debugEntry: {
          iteration,
          timestamp: Date.now(),
          generationPrompt: prompt,
          validationPrompt,
          rawValidationResponse: rawResponse,
          validationResult: result,
        },
      });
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

    // Not passed — collect all issues for this iteration
    const iterationIssues = [
      ...lastValidation.issues,
      ...lastValidation.missingDimensions.map(
        (d) => `The dimension "${d}" was missing — it MUST be labeled in the drawing`
      ),
    ];

    onEvent({
      view,
      status: "issues_found",
      iteration,
      maxIterations,
      issues: iterationIssues,
    });

    // Issue 15: Accumulate corrections across iterations
    correctionHistory.push({
      iteration,
      issues: iterationIssues,
    });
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
