import Anthropic from "@anthropic-ai/sdk";
import { ValidationResult } from "./types";

const anthropic = new Anthropic();

export async function validateDrawing(
  drawingBase64: string,
  validationPrompt: string
): Promise<ValidationResult> {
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
              data: drawingBase64,
            },
          },
          {
            type: "text",
            text: validationPrompt,
          },
        ],
      },
    ],
  });

  const responseText =
    message.content[0].type === "text" ? message.content[0].text : "";

  try {
    // Try direct parse first
    const parsed = JSON.parse(responseText);
    return normalizeValidationResult(parsed);
  } catch {
    // Try to extract JSON from the response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return normalizeValidationResult(parsed);
    }
    // If we can't parse, treat as a failure
    return {
      passed: false,
      labelsFound: [],
      issues: [
        "Could not parse validation response. Raw response: " +
          responseText.slice(0, 200),
      ],
      missingDimensions: [],
    };
  }
}

function normalizeValidationResult(raw: Record<string, unknown>): ValidationResult {
  return {
    passed: Boolean(raw.passed),
    labelsFound: Array.isArray(raw.labelsFound)
      ? raw.labelsFound.map((l: Record<string, unknown>) => ({
          label: String(l.label || ""),
          valueInDrawing: String(l.valueInDrawing || ""),
          expected: String(l.expected || ""),
          correct: Boolean(l.correct),
        }))
      : [],
    issues: Array.isArray(raw.issues) ? raw.issues.map(String) : [],
    missingDimensions: Array.isArray(raw.missingDimensions)
      ? raw.missingDimensions.map(String)
      : [],
  };
}
