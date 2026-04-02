import Anthropic from "@anthropic-ai/sdk";
import { Dimensions, SubMeasurement, ViewType } from "./types";

const anthropic = new Anthropic();

export async function detectSubMeasurements(
  imageBase64: string,
  productName: string,
  dimensions: Dimensions
): Promise<SubMeasurement[]> {
  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 2048,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: imageBase64,
            },
          },
          {
            type: "text",
            text: `You are a technical product analyst. Analyze this photograph of "${productName}" and suggest sub-measurements that would be important for a production-quality technical drawing.

The overall dimensions are:
- Width: ${dimensions.width}cm
- Height: ${dimensions.height}cm
- Depth: ${dimensions.depth}cm

Suggest detailed sub-measurements such as:
- Material thickness (e.g., wood thickness, metal gauge)
- Component dimensions (e.g., arm width, seat height, leg diameter, shelf spacing)
- Clearances and gaps
- Any other production-relevant measurements visible in the product

For each sub-measurement, estimate a reasonable value in cm based on the product proportions and the overall dimensions provided.

Also indicate which elevation views (front, side, back, top) would show each measurement.

Respond with ONLY valid JSON (no markdown, no code fences) as an array:
[
  {"name": "Seat Height", "value": 45.0, "views": ["front", "side"]},
  {"name": "Arm Width", "value": 8.5, "views": ["front", "top"]},
  {"name": "Wood Thickness", "value": 2.5, "views": ["side"]}
]

Suggest 4-8 sub-measurements. Use period (.) for decimals, never comma.`,
          },
        ],
      },
      {
        role: "assistant",
        content: "[",
      },
    ],
  });

  const rawText =
    message.content[0].type === "text" ? message.content[0].text : "";
  const responseText = "[" + rawText;

  try {
    const parsed = JSON.parse(responseText);
    return normalizeSubMeasurements(parsed);
  } catch {
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return normalizeSubMeasurements(parsed);
    }
    return [];
  }
}

function normalizeSubMeasurements(raw: unknown[]): SubMeasurement[] {
  const validViews: ViewType[] = ["front", "side", "back", "top"];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => ({
      name: String(item.name || ""),
      value: Number(item.value) || 0,
      views: Array.isArray(item.views)
        ? (item.views as string[]).filter((v): v is ViewType => validViews.includes(v as ViewType))
        : [],
    }))
    .filter((m) => m.name && m.value > 0);
}
