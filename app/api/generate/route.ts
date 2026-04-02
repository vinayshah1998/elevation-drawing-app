import { NextRequest } from "next/server";
import { processView } from "@/app/lib/orchestrator";
import {
  crossValidateViews,
  getCrossValidationPrompt,
} from "@/app/lib/cross-validator";
import { Dimensions, ViewType, ViewResult, SSEEvent } from "@/app/lib/types";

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
      const maxOuterIterations = 2;

      try {
        let viewResults: Partial<Record<ViewType, ViewResult | null>> = {
          front: null,
          side: null,
          back: null,
          top: null,
        };

        for (
          let outerIteration = 1;
          outerIteration <= maxOuterIterations;
          outerIteration++
        ) {
          // Determine which views need (re-)generation
          const viewsToRun =
            outerIteration === 1
              ? views
              : views.filter((v) => viewResults[v] === null);

          if (viewsToRun.length === 0) break;

          // Run views in parallel
          const results = await Promise.all(
            viewsToRun.map((view) =>
              processView(
                view,
                imageBuffer,
                productName,
                dimensions,
                maxIterations,
                sendEvent,
                undefined,
                // Pass cross-validation corrections for re-runs
                outerIteration > 1
                  ? (viewResults[view] as unknown as { _crossCorrections?: string[] })?._crossCorrections
                  : undefined
              )
            )
          );

          for (const result of results) {
            viewResults[result.view] = result;
          }

          // After first pass, check if all 3 views completed
          const allComplete = views.every((v) => viewResults[v] !== null);
          if (!allComplete) break;

          // Cross-validate all 3 views
          sendEvent({
            status: "cross_validating",
            outerIteration,
            maxOuterIterations,
          });

          const crossPrompt = getCrossValidationPrompt(
            productName,
            dimensions
          );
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

          // Cross-validation failed
          sendEvent({
            status: "cross_validation_failed",
            crossValidation: crossResult,
            outerIteration,
            maxOuterIterations,
          });

          // If this is the last outer iteration, don't re-run
          if (outerIteration >= maxOuterIterations) break;

          // Mark views that need corrections as null so they get re-run
          // Store the corrections for use in the next iteration
          const affectedViews = Object.keys(
            crossResult.perViewCorrections
          ) as ViewType[];

          for (const view of affectedViews) {
            const corrections = crossResult.perViewCorrections[view];
            if (corrections && corrections.length > 0) {
              // Store corrections and mark for re-run by using a wrapper
              viewResults[view] = null;
              // We need to pass corrections through - use a closure approach
              // by re-running processView with corrections in the next loop iteration
            }
          }

          // Re-run affected views with cross-validation corrections
          if (affectedViews.length > 0) {
            const rerunResults = await Promise.all(
              affectedViews
                .filter(
                  (v) => crossResult.perViewCorrections[v]?.length
                )
                .map((view) =>
                  processView(
                    view,
                    imageBuffer,
                    productName,
                    dimensions,
                    maxIterations,
                    sendEvent,
                    undefined,
                    crossResult.perViewCorrections[view]
                  )
                )
            );

            for (const result of rerunResults) {
              viewResults[result.view] = result;
            }

            // Do another cross-validation if we still have outer iterations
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

            break; // Done after re-run + re-validate
          }

          break; // No affected views, done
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
