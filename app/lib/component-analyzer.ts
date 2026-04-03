import Anthropic from "@anthropic-ai/sdk";
import { Dimensions, FurnitureAnalysis, FurnitureComponent, ViewType } from "./types";
import { detectMediaType } from "./image-utils";

const anthropic = new Anthropic();

export async function analyzeComponents(
  productImageBase64: string,
  productName: string,
  dimensions: Dimensions
): Promise<FurnitureAnalysis> {
  const prompt = getAnalysisPrompt(productName, dimensions);

  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 4096,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: detectMediaType(productImageBase64),
              data: productImageBase64,
            },
          },
          {
            type: "text",
            text: prompt,
          },
        ],
      },
      {
        role: "assistant",
        content: "{",
      },
    ],
  });

  const rawText =
    message.content[0].type === "text" ? message.content[0].text : "";
  const responseText = "{" + rawText;

  try {
    const parsed = JSON.parse(responseText);
    return normalizeAnalysis(parsed, dimensions);
  } catch {
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return normalizeAnalysis(parsed, dimensions);
    }
    return {
      productType: "unknown",
      components: [],
      confidence: 0,
    };
  }
}

function getAnalysisPrompt(productName: string, dimensions: Dimensions): string {
  return `You are an expert furniture analyst. Analyze this product photo of "${productName}" and identify all measurable sub-components.

Overall dimensions: Width=${dimensions.width}cm, Height=${dimensions.height}cm, Depth=${dimensions.depth}cm

For each visible component, estimate its proportional position within the overall dimensions.
- Heights are measured from bottom (0.0) to top (1.0)
- Widths are measured from left (0.0) to right (1.0)
- Depths are measured from front (0.0) to back (1.0)

Common furniture sub-measurements to look for (include all that apply):
- Leg height (from floor to bottom of seat/frame)
- Seat height (from floor to top of seat surface)
- Seat depth (front to back of seat cushion)
- Seat width (left to right of seat area, between arms if present)
- Arm height (from floor to top of armrest)
- Arm width (width/thickness of the arm)
- Back height (from seat surface to top of backrest)
- Overall back height (from floor to top of backrest - same as overall height for most seating)
- Cushion height/thickness
- Apron/rail height (structural rail below seat on tables/chairs)
- Table top thickness
- Shelf heights
- Drawer heights

For each component, specify which views it is visible from:
- "front": shows width and height
- "side": shows depth and height
- "back": shows width and height (from behind)
- "top": shows width and depth

Respond with ONLY valid JSON (no markdown, no code fences):
{
  "productType": "sofa",
  "components": [
    {
      "id": "leg_height",
      "name": "Leg",
      "label": "Leg Height",
      "measurementType": "height",
      "startProportion": 0.0,
      "endProportion": 0.15,
      "visibleInViews": ["front", "side", "back"]
    },
    {
      "id": "seat_height",
      "name": "Seat",
      "label": "Seat Height",
      "measurementType": "height",
      "startProportion": 0.0,
      "endProportion": 0.45,
      "visibleInViews": ["front", "side"]
    }
  ],
  "confidence": 0.85
}

Rules:
- All proportions must be between 0.0 and 1.0
- startProportion must be less than endProportion
- Include ONLY components you can clearly identify in the photo
- For height measurements: 0.0 = floor/bottom, 1.0 = top
- For width measurements: 0.0 = left edge, 1.0 = right edge
- For depth measurements: 0.0 = front edge, 1.0 = back edge
- Set confidence based on how clearly you can identify the components (0.0 to 1.0)
- Be conservative with proportions - it's better to be slightly off than wildly wrong`;
}

function normalizeAnalysis(
  raw: Record<string, unknown>,
  dimensions: Dimensions
): FurnitureAnalysis {
  const components: FurnitureComponent[] = [];

  if (Array.isArray(raw.components)) {
    for (const c of raw.components as Record<string, unknown>[]) {
      const measurementType = String(c.measurementType || "height") as "height" | "width" | "depth";
      const startProportion = clamp(Number(c.startProportion) || 0, 0, 1);
      const endProportion = clamp(Number(c.endProportion) || 0, 0, 1);

      if (endProportion <= startProportion) continue;

      const overallDim =
        measurementType === "height" ? dimensions.height :
        measurementType === "width" ? dimensions.width :
        dimensions.depth;

      const valueCm = Math.round((endProportion - startProportion) * overallDim * 10) / 10;

      const visibleInViews: ViewType[] = Array.isArray(c.visibleInViews)
        ? (c.visibleInViews as string[]).filter(
            (v): v is ViewType => ["front", "side", "back", "top"].includes(v)
          )
        : getDefaultViews(measurementType);

      components.push({
        id: String(c.id || `component_${components.length}`),
        name: String(c.name || ""),
        label: String(c.label || ""),
        measurementType,
        startProportion,
        endProportion,
        valueCm,
        visibleInViews,
      });
    }
  }

  return {
    productType: String(raw.productType || "unknown"),
    components,
    confidence: clamp(Number(raw.confidence) || 0, 0, 1),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getDefaultViews(measurementType: "height" | "width" | "depth"): ViewType[] {
  switch (measurementType) {
    case "height": return ["front", "side"];
    case "width": return ["front", "top"];
    case "depth": return ["side", "top"];
  }
}
