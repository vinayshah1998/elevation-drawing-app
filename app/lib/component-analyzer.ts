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

const VIEW_AXES: Record<ViewType, { horizontal: "width" | "depth"; vertical: "height" | "depth" }> = {
  front: { horizontal: "width", vertical: "height" },
  side: { horizontal: "depth", vertical: "height" },
  back: { horizontal: "width", vertical: "height" },
  top: { horizontal: "width", vertical: "depth" },
};

/**
 * Analyze a single generated elevation image to discover sub-measurements
 * visible in that specific view. Returns components scoped to that view.
 */
export async function analyzeViewComponents(
  viewImageBase64: string,
  view: ViewType,
  productName: string,
  dimensions: Dimensions
): Promise<FurnitureComponent[]> {
  const axes = VIEW_AXES[view];
  const horizDim = dimensions[axes.horizontal];
  const vertDim = dimensions[axes.vertical];

  const prompt = `You are an expert furniture analyst. You are looking at a ${view} elevation drawing of "${productName}".

Overall dimensions for this view:
- Horizontal axis (${axes.horizontal}): ${horizDim}cm
- Vertical axis (${axes.vertical}): ${vertDim}cm

Identify ALL measurable sub-components visible in this drawing. For each, estimate its proportional position along the relevant axis.

Common sub-measurements to look for (include all that apply):
- Leg height (from floor to bottom of seat/frame)
- Seat height (from floor to top of seat surface)
- Seat depth or seat width (depending on view)
- Arm height (from floor to top of armrest)
- Back height (from seat surface to top of backrest)
- Cushion thickness
- Apron/rail height
- Table top thickness
- Shelf heights, drawer heights
- Any other clearly identifiable sub-measurement

Respond with ONLY valid JSON (no markdown, no code fences):
{
  "components": [
    {
      "id": "leg_height",
      "name": "Leg",
      "label": "Leg Height",
      "measurementType": "${axes.vertical}",
      "startProportion": 0.0,
      "endProportion": 0.15
    }
  ]
}

Rules:
- measurementType must be either "${axes.horizontal}" or "${axes.vertical}" depending on which axis the measurement runs along
- For ${axes.vertical} measurements: 0.0 = bottom, 1.0 = top
- For ${axes.horizontal} measurements: 0.0 = left, 1.0 = right
- All proportions must be between 0.0 and 1.0
- startProportion must be less than endProportion
- Include ONLY components you can clearly identify in this drawing
- Be conservative — it's better to be slightly off than wildly wrong`;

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
              media_type: detectMediaType(viewImageBase64),
              data: viewImageBase64,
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

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(responseText);
  } catch {
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      parsed = JSON.parse(jsonMatch[0]);
    } else {
      return [];
    }
  }

  const components: FurnitureComponent[] = [];
  if (Array.isArray(parsed.components)) {
    for (const c of parsed.components as Record<string, unknown>[]) {
      const measurementType = String(c.measurementType || axes.vertical) as "height" | "width" | "depth";
      const startProportion = clamp(Number(c.startProportion) || 0, 0, 1);
      const endProportion = clamp(Number(c.endProportion) || 0, 0, 1);

      if (endProportion <= startProportion) continue;

      const overallDim =
        measurementType === "height" ? dimensions.height :
        measurementType === "width" ? dimensions.width :
        dimensions.depth;

      const valueCm = Math.round((endProportion - startProportion) * overallDim * 10) / 10;

      components.push({
        id: String(c.id || `${view}_component_${components.length}`),
        name: String(c.name || ""),
        label: String(c.label || ""),
        measurementType,
        startProportion,
        endProportion,
        valueCm,
        visibleInViews: [view],
      });
    }
  }

  return components;
}
