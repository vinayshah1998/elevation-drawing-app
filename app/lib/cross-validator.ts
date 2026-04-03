import Anthropic from "@anthropic-ai/sdk";
import { Dimensions, CrossValidationResult, FurnitureComponent, ViewType } from "./types";
import { detectMediaType } from "./image-utils";

const anthropic = new Anthropic();

export function getCrossValidationPrompt(
  productName: string,
  dimensions: Dimensions,
  components?: FurnitureComponent[]
): string {
  let subMeasurementSection = "";
  if (components && components.length > 0) {
    const lines = components.map(
      (c) => `- ${c.label}: ${c.valueCm}cm (${c.measurementType}, visible in: ${c.visibleInViews.join(", ")})`
    );
    subMeasurementSection = `\n\nSub-measurements that should also be labeled:\n${lines.join("\n")}`;
  }

  return `You are a quality control reviewer for technical product elevation drawings.

You are being shown 5 images:
1. The original product photograph (reference)
2. Front elevation drawing
3. Side elevation drawing
4. Back elevation drawing
5. Top elevation drawing (plan/bird's-eye view)

All drawings are of "${productName}" with these dimensions:
- Width: ${dimensions.width}cm
- Height: ${dimensions.height}cm
- Depth: ${dimensions.depth}cm
${Object.entries(dimensions.custom)
  .map(([k, v]) => `- ${k}: ${v}cm`)
  .join("\n")}${subMeasurementSection}

Your task is to check CROSS-VIEW CONSISTENCY:
1. Height must match across front, side, and back views (all should show the same height)
2. Width must match between front, back, and top views
3. Depth must match between side and top views
4. All 4 views must depict the same product with consistent proportions
5. The drawings should be consistent with the original product photograph
6. Sub-measurement dimension lines (if present) must be consistent across views that share the same measurement

Respond with ONLY valid JSON (no markdown, no code fences):
{
  "passed": false,
  "overallIssues": ["Heights don't match: front shows 100cm but side shows 95cm"],
  "perViewCorrections": {
    "side": ["Height must be 100cm to match front and back views"]
  }
}

Rules:
- "passed" is true ONLY if all views are mutually consistent
- "overallIssues" lists any cross-view inconsistencies found
- "perViewCorrections" maps view names ("front", "side", "back", "top") to specific corrections needed for that view. Only include views that need corrections.
- Focus on dimensional consistency and product identity — ignore minor stylistic differences between views`;
}

export async function crossValidateViews(
  productImageBase64: string,
  frontBase64: string,
  sideBase64: string,
  backBase64: string,
  topBase64: string,
  prompt: string
): Promise<{ result: CrossValidationResult; rawResponse: string }> {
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
              media_type: detectMediaType(productImageBase64),
              data: productImageBase64,
            },
          },
          {
            type: "text",
            text: "Original product photo (reference):",
          },
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: frontBase64,
            },
          },
          {
            type: "text",
            text: "Front elevation drawing:",
          },
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: sideBase64,
            },
          },
          {
            type: "text",
            text: "Side elevation drawing:",
          },
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: backBase64,
            },
          },
          {
            type: "text",
            text: "Back elevation drawing:",
          },
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: topBase64,
            },
          },
          {
            type: "text",
            text: "Top elevation drawing:",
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
    return { result: normalizeCrossValidationResult(parsed), rawResponse: responseText };
  } catch {
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return { result: normalizeCrossValidationResult(parsed), rawResponse: responseText };
    }
    return {
      result: {
        passed: false,
        overallIssues: [
          "Could not parse cross-validation response: " +
            responseText.slice(0, 200),
        ],
        perViewCorrections: {},
      },
      rawResponse: responseText,
    };
  }
}

function normalizeCrossValidationResult(
  raw: Record<string, unknown>
): CrossValidationResult {
  const perViewCorrections: Partial<Record<ViewType, string[]>> = {};
  if (raw.perViewCorrections && typeof raw.perViewCorrections === "object") {
    const pvc = raw.perViewCorrections as Record<string, unknown>;
    for (const view of ["front", "side", "back", "top"] as ViewType[]) {
      if (Array.isArray(pvc[view])) {
        perViewCorrections[view] = (pvc[view] as unknown[]).map(String);
      }
    }
  }

  return {
    passed: Boolean(raw.passed),
    overallIssues: Array.isArray(raw.overallIssues)
      ? raw.overallIssues.map(String)
      : [],
    perViewCorrections,
  };
}
