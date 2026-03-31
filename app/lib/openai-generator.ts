import OpenAI, { toFile } from "openai";

const openai = new OpenAI();

export async function generateElevation(
  productImageBytes: Buffer,
  prompt: string
): Promise<string> {
  const imageFile = await toFile(productImageBytes, "product.png", {
    type: "image/png",
  });

  const response = await openai.images.edit({
    model: "gpt-image-1",
    image: imageFile,
    prompt,
    n: 1,
    size: "1024x1536",
    quality: "high",
    // Issue 8: Explicit low fidelity — we want a new drawing, not a faithful edit
    input_fidelity: "low",
  });

  const b64 = response.data?.[0]?.b64_json;
  if (!b64) {
    throw new Error("No image returned from OpenAI");
  }

  return b64;
}
