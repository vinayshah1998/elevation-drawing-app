import Anthropic from "@anthropic-ai/sdk";
import { StyleSpec } from "./types";

const anthropic = new Anthropic();

export async function extractStyleSpec(
  drawingBase64: string
): Promise<StyleSpec> {
  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: drawingBase64,
            },
          },
          {
            type: "text",
            text: `Analyze this technical elevation drawing and describe its visual style characteristics so that subsequent drawings can match it exactly.

Respond with ONLY valid JSON (no markdown, no code fences):
{
  "lineWeight": "description of line thickness and quality",
  "shadingStyle": "description of shading technique used",
  "labelAppearance": "description of font style, size, and placement of dimension labels",
  "layoutConventions": "description of how dimensions are laid out (arrows, leaders, spacing)",
  "spacing": "description of margins and whitespace usage",
  "rawDescription": "A single paragraph describing the overall visual style in detail for use as a prompt instruction"
}`,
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
    return normalizeStyleSpec(parsed);
  } catch {
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return normalizeStyleSpec(parsed);
    }
    return {
      lineWeight: "",
      shadingStyle: "",
      labelAppearance: "",
      layoutConventions: "",
      spacing: "",
      rawDescription: "",
    };
  }
}

function normalizeStyleSpec(raw: Record<string, unknown>): StyleSpec {
  return {
    lineWeight: String(raw.lineWeight || ""),
    shadingStyle: String(raw.shadingStyle || ""),
    labelAppearance: String(raw.labelAppearance || ""),
    layoutConventions: String(raw.layoutConventions || ""),
    spacing: String(raw.spacing || ""),
    rawDescription: String(raw.rawDescription || ""),
  };
}
