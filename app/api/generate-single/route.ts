import { NextRequest } from "next/server";
import { processView } from "@/app/lib/orchestrator";
import { Dimensions, ViewType, SSEEvent, StyleSpec, ViewResult } from "@/app/lib/types";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const formData = await request.formData();

  const imageFile = formData.get("image") as File | null;
  const productName = formData.get("productName") as string;
  const dimensionsJson = formData.get("dimensions") as string;
  const view = formData.get("view") as ViewType;
  const maxIterations = parseInt(
    (formData.get("maxIterations") as string) ||
      process.env.DEFAULT_MAX_ITERATIONS ||
      "10",
    10
  );
  const styleSpecJson = formData.get("styleSpec") as string | null;
  const approvedViewsJson = formData.get("approvedViews") as string | null;

  if (!imageFile || !productName || !dimensionsJson || !view) {
    return new Response(
      JSON.stringify({
        error: "Missing required fields: image, productName, dimensions, view",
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

  let styleSpec: StyleSpec | undefined;
  if (styleSpecJson) {
    try {
      styleSpec = JSON.parse(styleSpecJson);
    } catch {
      // ignore invalid style spec
    }
  }

  let approvedViews: Record<string, ViewResult> | undefined;
  if (approvedViewsJson) {
    try {
      approvedViews = JSON.parse(approvedViewsJson);
    } catch {
      // ignore
    }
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

      try {
        await processView(
          view,
          imageBuffer,
          productName,
          dimensions,
          maxIterations,
          sendEvent,
          undefined,
          undefined,
          styleSpec,
          approvedViews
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
