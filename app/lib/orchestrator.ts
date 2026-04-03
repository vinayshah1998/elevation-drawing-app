import { generateElevation } from "./openai-generator";
import { validateDrawing } from "./claude-validator";
import { getGenerationPrompt, getValidationPrompt } from "./prompts";
import { analyzeViewComponents } from "./component-analyzer";
import { reconcileComponents } from "./component-reconciler";
import { Dimensions, FurnitureComponent, ViewType, ViewResult, SSEEvent } from "./types";

export async function processView(
  view: ViewType,
  productImageBytes: Buffer,
  productName: string,
  dimensions: Dimensions,
  maxIterations: number,
  onEvent: (event: SSEEvent) => void,
  humanFeedback?: string,
  crossValidationCorrections?: string[],
  components?: FurnitureComponent[]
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
      components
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
      humanFeedback,
      components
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

/**
 * Two-pass generation:
 * 1. Generate base elevation images with overall dimensions only
 * 2. Analyze each view for sub-measurements
 * 3. Reconcile across views for consistency
 * 4. Regenerate with sub-measurements included
 */
export async function processViewsTwoPass(
  views: ViewType[],
  productImageBytes: Buffer,
  originalImageBase64: string,
  productName: string,
  dimensions: Dimensions,
  maxIterations: number,
  onEvent: (event: SSEEvent) => void
): Promise<{ results: Record<ViewType, ViewResult>; components: FurnitureComponent[] }> {
  const viewResults: Record<string, ViewResult> = {};

  // --- Pass 1: Generate base images (overall dimensions only) ---
  const pass1Results = await Promise.all(
    views.map((view) =>
      processView(
        view,
        productImageBytes,
        productName,
        dimensions,
        maxIterations,
        (event) => onEvent({ ...event, pass: 1 }),
      )
    )
  );

  for (const result of pass1Results) {
    viewResults[result.view] = result;
    onEvent({
      view: result.view,
      status: "pass1_complete",
      image: result.imageBase64,
      pass: 1,
    });
  }

  // --- Per-view analysis: discover sub-measurements from each generated image ---
  const perViewComponents: Record<ViewType, FurnitureComponent[]> = {
    front: [], side: [], back: [], top: [],
  };

  const analysisResults = await Promise.all(
    views.map(async (view) => {
      const result = viewResults[view];
      if (!result?.imageBase64) return { view, components: [] };

      onEvent({ view, status: "analyzing_view" });

      const components = await analyzeViewComponents(
        result.imageBase64,
        view,
        productName,
        dimensions
      );

      return { view, components };
    })
  );

  for (const { view, components } of analysisResults) {
    perViewComponents[view] = components;
  }

  // --- Reconciliation: merge into one consistent set ---
  onEvent({ status: "reconciling" });

  const reconciledComponents = await reconcileComponents(
    perViewComponents,
    originalImageBase64,
    productName,
    dimensions
  );

  onEvent({
    status: "reconciled",
    components: reconciledComponents,
  });

  // --- Pass 2: Regenerate with reconciled sub-measurements ---
  const pass2Results = await Promise.all(
    views.map((view) =>
      processView(
        view,
        productImageBytes,
        productName,
        dimensions,
        maxIterations,
        (event) => onEvent({ ...event, pass: 2 }),
        undefined,
        undefined,
        reconciledComponents
      )
    )
  );

  for (const result of pass2Results) {
    viewResults[result.view] = result;
  }

  return {
    results: viewResults as Record<ViewType, ViewResult>,
    components: reconciledComponents,
  };
}
