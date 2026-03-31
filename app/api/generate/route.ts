import { NextRequest } from "next/server";
import { processView } from "@/app/lib/orchestrator";
import { Dimensions, ViewType, SSEEvent } from "@/app/lib/types";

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
      JSON.stringify({ error: "Missing required fields: image, productName, dimensions" }),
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

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function sendEvent(event: SSEEvent) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
        );
      }

      const views: ViewType[] = ["front", "side", "back"];

      try {
        await Promise.all(
          views.map((view) =>
            processView(
              view,
              imageBuffer,
              productName,
              dimensions,
              maxIterations,
              sendEvent
            )
          )
        );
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
