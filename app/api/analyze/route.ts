import { NextRequest } from "next/server";
import { analyzeComponents } from "@/app/lib/component-analyzer";
import { Dimensions } from "@/app/lib/types";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const formData = await request.formData();

  const imageFile = formData.get("image") as File | null;
  const productName = formData.get("productName") as string;
  const dimensionsJson = formData.get("dimensions") as string;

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

  try {
    const analysis = await analyzeComponents(
      imageBase64,
      productName,
      dimensions
    );

    return new Response(JSON.stringify(analysis), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: `Analysis failed: ${errorMsg}` }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
