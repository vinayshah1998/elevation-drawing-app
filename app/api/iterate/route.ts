import { NextRequest } from "next/server";
import { processView } from "@/app/lib/orchestrator";
import { FurnitureComponent, IterateRequest, SSEEvent } from "@/app/lib/types";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  let body: IterateRequest;
  try {
    body = await request.json();
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid JSON body" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const { image, productName, dimensions, view, humanFeedback } = body;
  const components: FurnitureComponent[] | undefined = (body as unknown as Record<string, unknown>).components as FurnitureComponent[] | undefined;

  if (!image || !productName || !dimensions || !view) {
    return new Response(
      JSON.stringify({ error: "Missing required fields" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Decode the original product photo from base64
  const imageBuffer = Buffer.from(image, "base64");

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function sendEvent(event: SSEEvent) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
        );
      }

      try {
        await processView(
          view,
          imageBuffer,
          productName,
          dimensions,
          1, // Single iteration for "one more iteration"
          sendEvent,
          humanFeedback,
          undefined,
          components
        );
      } catch (err) {
        const errorMsg =
          err instanceof Error ? err.message : "Unknown error";
        sendEvent({ view, status: "error", error: errorMsg });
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
