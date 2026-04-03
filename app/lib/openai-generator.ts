import OpenAI, { toFile } from "openai";
import { detectMediaType } from "./image-utils";

const openai = new OpenAI();

export async function generateElevation(
  productImageBytes: Buffer,
  prompt: string
): Promise<string> {
  const mediaType = detectMediaType(productImageBytes.toString("base64", 0, 16));
  const ext = mediaType === "image/jpeg" ? "jpg" : mediaType === "image/webp" ? "webp" : mediaType === "image/gif" ? "gif" : "png";
  const imageFile = await toFile(productImageBytes, `product.${ext}`, {
    type: mediaType,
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
