import Anthropic from "@anthropic-ai/sdk";
import { ValidationResult } from "./types";

const anthropic = new Anthropic();

export async function validateDrawing(
  drawingBase64: string,
  validationPrompt: string
): Promise<{ result: ValidationResult; rawResponse: string }> {
  // Issue 14: Use assistant prefill for reliable JSON output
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
      {
        role: "assistant",
        content: "{",
      },
    ],
  });

  const rawText =
    message.content[0].type === "text" ? message.content[0].text : "";
  // Prepend the "{" that was used as assistant prefill
  const responseText = "{" + rawText;

  try {
    const parsed = JSON.parse(responseText);
    return { result: normalizeValidationResult(parsed), rawResponse: responseText };
  } catch {
    // Try to extract JSON from the response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return { result: normalizeValidationResult(parsed), rawResponse: responseText };
    }
    return {
      result: {
        passed: false,
        labelsFound: [],
        issues: [
          "Could not parse validation response. Raw response: " +
            responseText.slice(0, 200),
        ],
        missingDimensions: [],
      },
      rawResponse: responseText,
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
