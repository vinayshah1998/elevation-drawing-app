import { NextRequest } from "next/server";
import { processView, processViewsTwoPass } from "@/app/lib/orchestrator";
import {
  crossValidateViews,
  getCrossValidationPrompt,
} from "@/app/lib/cross-validator";
import { Dimensions, FurnitureComponent, ViewType, ViewResult, SSEEvent } from "@/app/lib/types";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const formData = await request.formData();

  const imageFile = formData.get("image") as File | null;
  const productName = formData.get("productName") as string;
  const dimensionsJson = formData.get("dimensions") as string;
  const maxIterations = parseInt(
    (formData.get("maxIterations") as string) ||
      process.env.DEFAULT_MAX_ITERATIONS ||
      "10",
    10
  );
  const componentsJson = formData.get("components") as string | null;
  let components: FurnitureComponent[] | undefined;
  if (componentsJson) {
    try {
      components = JSON.parse(componentsJson);
    } catch {
      // Ignore invalid components — proceed without sub-measurements
    }
  }

  if (!imageFile || !productName || !dimensionsJson) {
    return new Response(
      JSON.stringify({
        error: "Missing required fields: image, productName, dimensions",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  let dimensions: Dimensions;
  try {
    dimensions = JSON.parse(dimensionsJson);
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid dimensions JSON" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const imageBuffer = Buffer.from(await imageFile.arrayBuffer());
  const imageBase64 = imageBuffer.toString("base64");

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function sendEvent(event: SSEEvent) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
        );
      }

      const views: ViewType[] = ["front", "side", "back", "top"];

      try {
        if (components && components.length > 0) {
          // Single-pass: components already provided (from manual analysis)
          await singlePassGenerate(
            views, imageBuffer, imageBase64, productName,
            dimensions, maxIterations, components, sendEvent
          );
        } else {
          // Two-pass: discover sub-measurements automatically
          await processViewsTwoPass(
            views, imageBuffer, imageBase64, productName,
            dimensions, maxIterations, sendEvent
          );
        }
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : "Unknown error";
        sendEvent({
          view: "front",
          status: "error",
          error: errorMsg,
        });
      }

      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

/** Single-pass generation with pre-provided components + cross-validation */
async function singlePassGenerate(
  views: ViewType[],
  imageBuffer: Buffer,
  imageBase64: string,
  productName: string,
  dimensions: Dimensions,
  maxIterations: number,
  components: FurnitureComponent[],
  sendEvent: (event: SSEEvent) => void
) {
  const maxOuterIterations = 2;
  let viewResults: Record<ViewType, ViewResult | null> = {
    front: null, side: null, back: null, top: null,
  };

  for (
    let outerIteration = 1;
    outerIteration <= maxOuterIterations;
    outerIteration++
  ) {
    const viewsToRun =
      outerIteration === 1
        ? views
        : views.filter((v) => viewResults[v] === null);

    if (viewsToRun.length === 0) break;

    const results = await Promise.all(
      viewsToRun.map((view) =>
        processView(
          view, imageBuffer, productName, dimensions,
          maxIterations, sendEvent, undefined,
          outerIteration > 1
            ? (viewResults[view] as unknown as { _crossCorrections?: string[] })?._crossCorrections
            : undefined,
          components
        )
      )
    );

    for (const result of results) {
      viewResults[result.view] = result;
    }

    const allComplete = views.every((v) => viewResults[v] !== null);
    if (!allComplete) break;

    sendEvent({
      status: "cross_validating",
      outerIteration,
      maxOuterIterations,
    });

    const crossPrompt = getCrossValidationPrompt(productName, dimensions, components);
    const { result: crossResult } = await crossValidateViews(
      imageBase64,
      viewResults.front!.imageBase64,
      viewResults.side!.imageBase64,
      viewResults.back!.imageBase64,
      viewResults.top!.imageBase64,
      crossPrompt
    );

    if (crossResult.passed) {
      sendEvent({
        status: "cross_validation_passed",
        crossValidation: crossResult,
        outerIteration,
        maxOuterIterations,
      });
      break;
    }

    sendEvent({
      status: "cross_validation_failed",
      crossValidation: crossResult,
      outerIteration,
      maxOuterIterations,
    });

    if (outerIteration >= maxOuterIterations) break;

    const affectedViews = Object.keys(
      crossResult.perViewCorrections
    ) as ViewType[];

    for (const view of affectedViews) {
      const corrections = crossResult.perViewCorrections[view];
      if (corrections && corrections.length > 0) {
        viewResults[view] = null;
      }
    }

    if (affectedViews.length > 0) {
      const rerunResults = await Promise.all(
        affectedViews
          .filter((v) => crossResult.perViewCorrections[v]?.length)
          .map((view) =>
            processView(
              view, imageBuffer, productName, dimensions,
              maxIterations, sendEvent, undefined,
              crossResult.perViewCorrections[view],
              components
            )
          )
      );

      for (const result of rerunResults) {
        viewResults[result.view] = result;
      }

      if (outerIteration < maxOuterIterations) {
        sendEvent({
          status: "cross_validating",
          outerIteration: outerIteration + 1,
          maxOuterIterations,
        });

        const { result: revalidation } = await crossValidateViews(
          imageBase64,
          viewResults.front!.imageBase64,
          viewResults.side!.imageBase64,
          viewResults.back!.imageBase64,
          viewResults.top!.imageBase64,
          crossPrompt
        );

        if (revalidation.passed) {
          sendEvent({
            status: "cross_validation_passed",
            crossValidation: revalidation,
            outerIteration: outerIteration + 1,
            maxOuterIterations,
          });
        } else {
          sendEvent({
            status: "cross_validation_failed",
            crossValidation: revalidation,
            outerIteration: outerIteration + 1,
            maxOuterIterations,
          });
        }
      }

      break;
    }

    break;
  }
}
