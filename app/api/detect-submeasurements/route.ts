import { NextRequest } from "next/server";
import { detectSubMeasurements } from "@/app/lib/submeasurement-detector";
import { Dimensions } from "@/app/lib/types";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  let body: { image: string; productName: string; dimensions: Dimensions };
  try {
    body = await request.json();
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid JSON body" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const { image, productName, dimensions } = body;

  if (!image || !productName || !dimensions) {
    return new Response(
      JSON.stringify({ error: "Missing required fields: image, productName, dimensions" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const subMeasurements = await detectSubMeasurements(image, productName, dimensions);
    return new Response(JSON.stringify(subMeasurements), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMsg }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
