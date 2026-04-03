import Anthropic from "@anthropic-ai/sdk";
import { Dimensions, FurnitureComponent, ViewType } from "./types";
import { detectMediaType } from "./image-utils";

const anthropic = new Anthropic();

/**
 * Reconcile per-view component analyses into one canonical, cross-view-consistent set.
 * Claude reviews all per-view analyses together with the original photo to resolve conflicts.
 */
export async function reconcileComponents(
  perViewComponents: Record<ViewType, FurnitureComponent[]>,
  originalImageBase64: string,
  productName: string,
  dimensions: Dimensions
): Promise<FurnitureComponent[]> {
  const viewSummaries = (Object.entries(perViewComponents) as [ViewType, FurnitureComponent[]][])
    .map(([view, comps]) => {
      if (comps.length === 0) return `${view} view: no sub-measurements found`;
      const lines = comps.map(
        (c) => `  - ${c.label} (${c.measurementType}): ${c.valueCm}cm [${c.startProportion.toFixed(2)}–${c.endProportion.toFixed(2)}]`
      );
      return `${view} view:\n${lines.join("\n")}`;
    })
    .join("\n\n");

  const prompt = `You are an expert furniture analyst ensuring cross-view measurement consistency.

Product: "${productName}"
Overall dimensions: Width=${dimensions.width}cm, Height=${dimensions.height}cm, Depth=${dimensions.depth}cm

Four elevation views were analyzed independently for sub-measurements. Here are the raw results:

${viewSummaries}

Your task is to RECONCILE these into ONE canonical list of sub-measurements that is consistent across all views. This is critical — carpenters will use these drawings, so the same physical feature must show the same value in every view.

Steps:
1. GROUP components that refer to the same physical feature across views (e.g., "Leg Height" from front and "Leg Height" from side are the same leg)
2. RESOLVE conflicts — if the same feature has different values in different views, pick the most accurate one. Consider:
   - Height measurements are most accurate from front or side views (both show full height)
   - Width measurements are most accurate from front or back views
   - Depth measurements are most accurate from side or top views
3. ASSIGN correct visibleInViews — list ALL views where the measurement should appear:
   - Height measurements: visible in front, side, and back (all show height axis)
   - Width measurements: visible in front, back, and top (all show width axis)
   - Depth measurements: visible in side and top (both show depth axis)
4. KEEP proportions consistent — if a feature starts at 0% and ends at 15% of height, that must be the same in all views that show it

Respond with ONLY valid JSON (no markdown, no code fences):
{
  "components": [
    {
      "id": "leg_height",
      "name": "Leg",
      "label": "Leg Height",
      "measurementType": "height",
      "startProportion": 0.0,
      "endProportion": 0.15,
      "visibleInViews": ["front", "side", "back"]
    }
  ]
}

Rules:
- Each component must have a unique id
- measurementType must be "height", "width", or "depth"
- All proportions must be between 0.0 and 1.0
- startProportion must be less than endProportion
- visibleInViews must only contain views where that measurement axis is visible
- Do NOT include components you have low confidence in — only clear, identifiable features
- The reconciled values must be physically consistent with the overall dimensions`;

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
              media_type: detectMediaType(originalImageBase64),
              data: originalImageBase64,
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
        : getDefaultViewsForType(measurementType);

      components.push({
        id: String(c.id || `reconciled_${components.length}`),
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

  return components;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getDefaultViewsForType(measurementType: "height" | "width" | "depth"): ViewType[] {
  switch (measurementType) {
    case "height": return ["front", "side", "back"];
    case "width": return ["front", "back", "top"];
    case "depth": return ["side", "top"];
  }
}
