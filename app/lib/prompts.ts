import { Dimensions, FurnitureComponent, ViewType } from "./types";

function formatDimensions(dimensions: Dimensions, view: ViewType): string {
  const lines: string[] = [];

  if (view === "front" || view === "back") {
    lines.push(`- Overall Width: ${dimensions.width}cm`);
    lines.push(`- Overall Height: ${dimensions.height}cm`);
  } else if (view === "side") {
    lines.push(`- Overall Depth: ${dimensions.depth}cm`);
    lines.push(`- Overall Height: ${dimensions.height}cm`);
  } else if (view === "top") {
    lines.push(`- Overall Width: ${dimensions.width}cm`);
    lines.push(`- Overall Depth: ${dimensions.depth}cm`);
  }

  for (const [key, value] of Object.entries(dimensions.custom)) {
    lines.push(`- ${key}: ${value}cm`);
  }

  return lines.join("\n");
}

const VIEW_DESCRIPTIONS: Record<ViewType, string> = {
  front:
    "Front elevation — looking directly at the front face. Show the full width and height.",
  side: "Side elevation — looking at the product from the side. Show the full depth and height.",
  back: "Back elevation — looking at the back face. Show the full width and height from behind.",
  top: "Top elevation (plan view) — looking straight down from above. Show the full width and depth.",
};

// Issue 15: Format correction history with context per iteration
function formatCorrectionHistory(
  correctionHistory: { iteration: number; issues: string[] }[]
): string {
  if (correctionHistory.length === 0) return "";

  const sections: string[] = [];

  for (const entry of correctionHistory) {
    const isLatest = entry === correctionHistory[correctionHistory.length - 1];
    if (isLatest) {
      sections.push(
        `Issues from attempt ${entry.iteration} (MUST fix now):\n${entry.issues.map((i) => `  - ${i}`).join("\n")}`
      );
    } else {
      sections.push(
        `Issues from attempt ${entry.iteration} (should already be fixed — do NOT re-introduce):\n${entry.issues.map((i) => `  - ${i}`).join("\n")}`
      );
    }
  }

  return sections.join("\n\n");
}

// Issue 16: Detect persistent issues and add escalation prefix
function escalatePersistentIssues(
  correctionHistory: { iteration: number; issues: string[] }[]
): string[] {
  if (correctionHistory.length < 3) return [];

  const issueCounts: Record<string, number> = {};
  for (const entry of correctionHistory) {
    for (const issue of entry.issues) {
      const key = issue.toLowerCase();
      issueCounts[key] = (issueCounts[key] || 0) + 1;
    }
  }

  return Object.entries(issueCounts)
    .filter(([, count]) => count >= 3)
    .map(
      ([issue]) =>
        `THIS ISSUE HAS FAILED TO BE FIXED ${issueCounts[issue]} TIMES. PRIORITIZE THIS ABOVE ALL ELSE: ${issue}`
    );
}

function formatSubMeasurements(
  components: FurnitureComponent[],
  view: ViewType
): string {
  const visible = components.filter((c) => c.visibleInViews.includes(view));
  if (visible.length === 0) return "";

  const lines = visible.map((c) => {
    const pctStart = Math.round(c.startProportion * 100);
    const pctEnd = Math.round(c.endProportion * 100);
    return `- ${c.label}: ${c.valueCm}cm (spans ${pctStart}%–${pctEnd}% of overall ${c.measurementType})`;
  });

  return `\n\nSUB-MEASUREMENT DIMENSION LINES (must ALSO appear in the drawing with labeled dimension lines):
${lines.join("\n")}

Each sub-measurement must have its own dimension line with arrows, placed alongside the drawing (not overlapping the overall dimension lines). Use the position percentages to place them accurately relative to the product outline. Stack sub-measurements on the opposite side from the overall dimensions where possible (e.g., overall height on the left, sub-measurements on the right).`;
}

export function getGenerationPrompt(
  view: ViewType,
  productName: string,
  dimensions: Dimensions,
  corrections?: string[],
  humanFeedback?: string,
  correctionHistory?: { iteration: number; issues: string[] }[],
  crossValidationCorrections?: string[],
  components?: FurnitureComponent[]
): string {
  const dimText = formatDimensions(dimensions, view);
  const viewDesc = VIEW_DESCRIPTIONS[view];

  // Issue 3: Explicit instruction to create NEW drawing
  let prompt = `IMPORTANT: Create a completely NEW technical line drawing from scratch. Do NOT annotate, modify, or overlay anything on the product photograph. The photo is reference only — use it to understand the product's shape and proportions, then draw a new 2D elevation.

You are a technical product illustrator. Using the provided product photo as reference, create a ${view} elevation drawing of "${productName}".

View: ${viewDesc}

This must be a flat 2D orthographic projection — no perspective, no vanishing points, no 3D effects. As if the product were pressed flat against a wall and traced.

CRITICAL — DIMENSION LABEL REQUIREMENTS:
- Every dimension label must show the EXACT number followed by "cm" (e.g., "${dimensions.width}cm")
- Numbers must be large, bold, and perfectly readable with zero ambiguity
- Place dimension text OUTSIDE the drawing outline, not overlapping any lines
- Use horizontal text only (no rotated/vertical text)
- Each dimension line must have arrows at both ends pointing to the measured extent
- Leave clear white space around each number

The drawing MUST include these exact dimensions as labeled dimension lines:
${dimText}

Only label dimensions that are visible/measurable from this viewing angle. If a custom dimension cannot be shown from this view, omit it.`;

  if (components && components.length > 0) {
    prompt += formatSubMeasurements(components, view);
  }

  // Issue 6: Corrections BEFORE style requirements for higher weight
  if (correctionHistory && correctionHistory.length > 0) {
    // Issue 16: Escalate persistent issues
    const escalated = escalatePersistentIssues(correctionHistory);
    if (escalated.length > 0) {
      prompt += `\n\n${escalated.join("\n")}`;
    }

    prompt += `\n\nMANDATORY CORRECTIONS — HIGHEST PRIORITY:
${formatCorrectionHistory(correctionHistory)}

Pay special attention to these corrections. The dimension labels MUST exactly match the values specified above.`;
  } else if (corrections && corrections.length > 0) {
    // Fallback for single-iteration mode (iterate endpoint)
    prompt += `\n\nMANDATORY CORRECTIONS — HIGHEST PRIORITY:
${corrections.map((c) => `- ${c}`).join("\n")}

Pay special attention to these corrections. The dimension labels MUST exactly match the values specified above.`;
  }

  if (crossValidationCorrections && crossValidationCorrections.length > 0) {
    prompt += `\n\nCROSS-VIEW CONSISTENCY CORRECTIONS — HIGHEST PRIORITY:
${crossValidationCorrections.map((c) => `- ${c}`).join("\n")}

These corrections come from comparing all 4 elevation views together. The views must be consistent with each other (matching heights, widths, depths, and proportions).`;
  }

  if (humanFeedback) {
    prompt += `\n\nADDITIONAL REQUIREMENTS FROM USER:
${humanFeedback}`;
  }

  // Issue 1: Split hand-sketched lines from crisp text
  prompt += `\n\nStyle requirements:
- The product outline and structural lines should have a clean, slightly hand-drawn quality
- ALL text, numbers, and dimension labels must be CRISP, BOLD, and perfectly legible — as if typed, not hand-drawn
- Use a large, bold sans-serif font for all dimension numbers (minimum equivalent of 24pt)
- White/light background
- Include a title at the bottom: "${productName} — ${view.charAt(0).toUpperCase() + view.slice(1)} Elevation"
- Use subtle grayscale shading to convey depth, form, and surface texture
- Do not let shading overlap or obscure any dimension labels or text
- Professional technical drawing style suitable for client presentations`;

  // Issue 7: Negative constraints
  prompt += `\n\nDo NOT include:
- Any dimensions not listed above
- Full color or bright colors (use black lines with grayscale shading only)
- 3D perspective or isometric views
- The product photograph itself`;

  return prompt;
}

export function getValidationPrompt(
  productName: string,
  dimensions: Dimensions,
  view: ViewType,
  humanFeedback?: string,
  components?: FurnitureComponent[]
): string {
  const allDims: Record<string, number> = {};

  if (view === "front" || view === "back") {
    allDims["Overall Width"] = dimensions.width;
    allDims["Overall Height"] = dimensions.height;
  } else if (view === "side") {
    allDims["Overall Depth"] = dimensions.depth;
    allDims["Overall Height"] = dimensions.height;
  } else if (view === "top") {
    allDims["Overall Width"] = dimensions.width;
    allDims["Overall Depth"] = dimensions.depth;
  }

  for (const [key, value] of Object.entries(dimensions.custom)) {
    allDims[key] = value;
  }

  if (components && components.length > 0) {
    const visible = components.filter((c) => c.visibleInViews.includes(view));
    for (const c of visible) {
      allDims[c.label] = c.valueCm;
    }
  }

  const dimLines = Object.entries(allDims)
    .map(([k, v]) => `- ${k}: ${v}cm`)
    .join("\n");

  // Issue 10: Check if image is actually a drawing
  let prompt = `You are a quality control reviewer for technical product drawings.

FIRST: Verify that this image is a technical elevation/line drawing (not a photograph, not a 3D render, not abstract art). If it is NOT a technical drawing, respond with:
{"passed": false, "labelsFound": [], "issues": ["Image is not a technical elevation drawing — it appears to be a photograph or non-technical image"], "missingDimensions": []}

I am showing you a ${view} elevation drawing of "${productName}". Your job is to read every dimension label visible in the drawing and verify it against the ground truth dimensions provided below.

Ground truth dimensions:
${dimLines}`;

  // Issue 13: Specific instructions for human feedback
  if (humanFeedback) {
    prompt += `\n\nThe user specifically requested: "${humanFeedback}"
You MUST verify that this feedback was incorporated into the drawing. Check whether the drawing reflects the user's request — including visual, stylistic, or structural changes. If the drawing does NOT reflect the user's feedback, add a specific issue describing what is missing and set "passed" to false.`;
  }

  // Issue 12: OCR guidance for AI-generated text
  prompt += `\n\nNote: This drawing was AI-generated, so text may be slightly imperfect. Read each number as carefully as possible. If a digit is ambiguous (could be "8" or "6"), note the ambiguity in "issues" and treat it as incorrect.`;

  // Issue 11: Label name matching flexibility
  prompt += `\n\nLabel matching rules:
- Match dimensions by their meaning, not exact label text. "Width", "Overall Width", "Total Width", or "W" all refer to the same dimension.
- The NUMBER must match exactly. The label text can vary.
- If a dimension is shown with arrows and the correct number but no text label, count it as present and correct.`;

  // Issue 9: Concrete JSON example (not "true or false")
  prompt += `\n\nAnalyze the drawing carefully and respond with ONLY valid JSON in this exact format (no markdown, no code fences):
{
  "passed": false,
  "labelsFound": [
    {"label": "Overall Width", "valueInDrawing": "800cm", "expected": "800cm", "correct": true},
    {"label": "Overall Height", "valueInDrawing": "950cm", "expected": "1000cm", "correct": false}
  ],
  "issues": [
    "Overall Height shows 950cm but should be 1000cm"
  ],
  "missingDimensions": ["Overall Depth"]
}

Rules:
- "passed" should be true ONLY if ALL dimensions are present and correct
- If a dimension label is present but shows the wrong value, include it in "issues"
- If a dimension is missing entirely, include it in "missingDimensions"
- Be strict: the numbers must match exactly
- Ignore minor stylistic issues UNLESS they violate specific requirements below
- The drawing MUST include grayscale shading for depth and form. If the drawing is pure flat line art with zero shading, add "Drawing lacks grayscale shading for depth and form" to "issues" and set "passed" to false`;

  return prompt;
}
