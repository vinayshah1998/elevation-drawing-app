import { Dimensions, ViewType, StyleSpec } from "./types";

function formatDimensions(dimensions: Dimensions, view: ViewType): string {
  const lines: string[] = [];

  if (view === "front" || view === "back" || view === "reference") {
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

  // Sub-measurements filtered by current view
  if (dimensions.subMeasurements) {
    const viewSubs = dimensions.subMeasurements.filter(
      (sm) => sm.views.includes(view) || (view === "reference" && sm.views.includes("front"))
    );
    if (viewSubs.length > 0) {
      lines.push("");
      lines.push("Sub-measurements (use thinner dimension lines and slightly smaller labels):");
      for (const sm of viewSubs) {
        lines.push(`- ${sm.name}: ${sm.value}cm`);
      }
    }
  }

  return lines.join("\n");
}

const VIEW_DESCRIPTIONS: Record<ViewType, string> = {
  reference:
    "Reference view — matching the exact camera angle of the provided photograph. Preserve the perspective/angle as seen in the photo.",
  front:
    "Front elevation — looking directly at the front face. Show the full width and height.",
  side: "Side elevation — looking at the product from the side. Show the full depth and height.",
  back: "Back elevation — looking at the back face. Show the full width and height from behind.",
  top: "Top elevation (plan view) — looking straight down from above. Show the full width and depth.",
  joinery: "Joinery detail diagram — exploded views of joints and connections.",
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

export function getGenerationPrompt(
  view: ViewType,
  productName: string,
  dimensions: Dimensions,
  corrections?: string[],
  humanFeedback?: string,
  correctionHistory?: { iteration: number; issues: string[] }[],
  crossValidationCorrections?: string[],
  styleSpec?: StyleSpec
): string {
  // Joinery uses a completely different prompt
  if (view === "joinery") {
    return getJoineryGenerationPrompt(productName, dimensions, corrections, humanFeedback, correctionHistory, styleSpec);
  }

  // Reference view uses a special prompt
  if (view === "reference") {
    return getReferenceGenerationPrompt(productName, dimensions, corrections, humanFeedback, correctionHistory, styleSpec);
  }

  const dimText = formatDimensions(dimensions, view);
  const viewDesc = VIEW_DESCRIPTIONS[view];

  // Issue 3: Explicit instruction to create NEW drawing
  let prompt = `IMPORTANT: Create a completely NEW technical line drawing from scratch. Do NOT annotate, modify, or overlay anything on the product photograph. The photo is reference only — use it to understand the product's shape and proportions, then draw a new 2D elevation.

You are a technical product illustrator. Using the provided product photo as reference, create a ${view} elevation drawing of "${productName}".

View: ${viewDesc}

This must be a flat 2D orthographic projection — no perspective, no vanishing points, no 3D effects. As if the product were pressed flat against a wall and traced.

CRITICAL — DIMENSION LABEL REQUIREMENTS:
- Every dimension label must show the EXACT number followed by "cm" (e.g., "${dimensions.width}cm")
- All decimal numbers must use a period (.) as the decimal separator, NEVER a comma. Example: 12.5cm NOT 12,5cm
- Numbers must be large, bold, and perfectly readable with zero ambiguity
- Place dimension text OUTSIDE the drawing outline, not overlapping any lines
- Use horizontal text only (no rotated/vertical text)
- Each dimension line must have arrows at both ends pointing to the measured extent
- Leave clear white space around each number
- All dimension labels must use the same font, size, and style
- Align labels consistently: horizontal dimensions along the top/bottom, vertical dimensions along the sides
- Use identical arrow styles throughout

The drawing MUST include these exact dimensions as labeled dimension lines:
${dimText}

Only label dimensions that are visible/measurable from this viewing angle. If a custom dimension cannot be shown from this view, omit it.

The drawing must fill the canvas proportionally. The product should occupy approximately 60-70% of the image height and width, with the remaining space used for dimension labels and margins.`;

  // Finished Floor Line (for views with height)
  if (view !== "top") {
    prompt += `\n\nDraw a horizontal dashed line at the bottom of the product labeled 'FFL' (Finished Floor Line). This line represents the floor level. All height measurements should reference from this line.`;
  }

  // Upholstery stitch & joint lines
  prompt += `\n\nWhere the product has upholstery, show stitch lines as fine dashed lines. Where structural joints or assembly points are visible, show them as distinct line types. These construction details make the drawing production-ready.`;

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
    prompt += `\n\nMANDATORY CORRECTIONS — HIGHEST PRIORITY:
${corrections.map((c) => `- ${c}`).join("\n")}

Pay special attention to these corrections. The dimension labels MUST exactly match the values specified above.`;
  }

  if (crossValidationCorrections && crossValidationCorrections.length > 0) {
    prompt += `\n\nCROSS-VIEW CONSISTENCY CORRECTIONS — HIGHEST PRIORITY:
${crossValidationCorrections.map((c) => `- ${c}`).join("\n")}

These corrections come from comparing all elevation views together. The views must be consistent with each other (matching heights, widths, depths, and proportions).`;
  }

  if (humanFeedback) {
    prompt += `\n\nADDITIONAL REQUIREMENTS FROM USER:
${humanFeedback}`;
  }

  // Style spec from approved reference drawing
  if (styleSpec?.rawDescription) {
    prompt += `\n\nVISUAL STYLE CONSISTENCY (match the approved reference drawing):
${styleSpec.rawDescription}
- Line weight: ${styleSpec.lineWeight}
- Shading: ${styleSpec.shadingStyle}
- Labels: ${styleSpec.labelAppearance}
- Layout: ${styleSpec.layoutConventions}`;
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

function getReferenceGenerationPrompt(
  productName: string,
  dimensions: Dimensions,
  corrections?: string[],
  humanFeedback?: string,
  correctionHistory?: { iteration: number; issues: string[] }[],
  styleSpec?: StyleSpec
): string {
  const dimText = formatDimensions(dimensions, "reference");

  let prompt = `IMPORTANT: Create a completely NEW technical line drawing from scratch. Do NOT annotate, modify, or overlay anything on the product photograph.

You are a technical product illustrator. Create a technical drawing of "${productName}" that matches the EXACT viewing angle of the provided photograph. This is NOT a standard orthographic view — preserve the perspective/angle as seen in the photo.

The drawing should look like the photo was traced into a clean technical illustration, maintaining the same angle and proportions.

CRITICAL — DIMENSION LABEL REQUIREMENTS:
- Every dimension label must show the EXACT number followed by "cm" (e.g., "${dimensions.width}cm")
- All decimal numbers must use a period (.) as the decimal separator, NEVER a comma
- Numbers must be large, bold, and perfectly readable
- Place dimension text OUTSIDE the drawing outline
- Use horizontal text only
- Each dimension line must have arrows at both ends
- Leave clear white space around each number
- All dimension labels must use the same font, size, and style

The drawing MUST include these dimensions:
${dimText}

Draw a horizontal dashed line at the bottom of the product labeled 'FFL' (Finished Floor Line).

Where the product has upholstery, show stitch lines as fine dashed lines. Where structural joints or assembly points are visible, show them as distinct line types.

The product should occupy approximately 60-70% of the image area.`;

  if (correctionHistory && correctionHistory.length > 0) {
    const escalated = escalatePersistentIssues(correctionHistory);
    if (escalated.length > 0) {
      prompt += `\n\n${escalated.join("\n")}`;
    }
    prompt += `\n\nMANDATORY CORRECTIONS — HIGHEST PRIORITY:
${formatCorrectionHistory(correctionHistory)}`;
  } else if (corrections && corrections.length > 0) {
    prompt += `\n\nMANDATORY CORRECTIONS — HIGHEST PRIORITY:
${corrections.map((c) => `- ${c}`).join("\n")}`;
  }

  if (humanFeedback) {
    prompt += `\n\nADDITIONAL REQUIREMENTS FROM USER:
${humanFeedback}`;
  }

  if (styleSpec?.rawDescription) {
    prompt += `\n\nVISUAL STYLE:
${styleSpec.rawDescription}`;
  }

  prompt += `\n\nStyle requirements:
- Clean, slightly hand-drawn quality for product lines
- CRISP, BOLD text for all labels (as if typed)
- Large, bold sans-serif font for dimension numbers
- White/light background
- Title at bottom: "${productName} — Reference View"
- Subtle grayscale shading for depth and form
- Professional technical drawing style

Do NOT include:
- Dimensions not listed above
- Full color or bright colors
- The product photograph itself`;

  return prompt;
}

function getJoineryGenerationPrompt(
  productName: string,
  dimensions: Dimensions,
  corrections?: string[],
  humanFeedback?: string,
  correctionHistory?: { iteration: number; issues: string[] }[],
  styleSpec?: StyleSpec
): string {
  let prompt = `IMPORTANT: Create a completely NEW technical joinery diagram from scratch.

You are a technical product illustrator specializing in joinery and construction details. Create a joinery detail diagram for "${productName}".

Overall product dimensions for reference:
- Width: ${dimensions.width}cm
- Height: ${dimensions.height}cm
- Depth: ${dimensions.depth}cm

REQUIREMENTS:
1. Show the main product outline at center (simplified, not full detail)
2. For each visible joint/connection point, draw a circle callout bubble with a leader line to an exploded/zoomed detail view of that joint
3. Each detail view should show:
   - Joint type (mortise & tenon, dowel, dovetail, dado, biscuit, etc.)
   - The parts being connected
   - Any hardware used (screws, brackets, etc.)
4. Number each callout sequentially (1, 2, 3, ...)
5. Include a legend/key at the bottom listing each callout number and its joint type

All decimal numbers must use a period (.) as the decimal separator, NEVER a comma.

The diagram should fill the canvas proportionally with ~60-70% usage.`;

  if (correctionHistory && correctionHistory.length > 0) {
    const escalated = escalatePersistentIssues(correctionHistory);
    if (escalated.length > 0) {
      prompt += `\n\n${escalated.join("\n")}`;
    }
    prompt += `\n\nMANDATORY CORRECTIONS:
${formatCorrectionHistory(correctionHistory)}`;
  } else if (corrections && corrections.length > 0) {
    prompt += `\n\nMANDATORY CORRECTIONS:
${corrections.map((c) => `- ${c}`).join("\n")}`;
  }

  if (humanFeedback) {
    prompt += `\n\nADDITIONAL REQUIREMENTS FROM USER:
${humanFeedback}`;
  }

  if (styleSpec?.rawDescription) {
    prompt += `\n\nVISUAL STYLE (match the approved reference drawing):
${styleSpec.rawDescription}`;
  }

  prompt += `\n\nStyle:
- Clean technical illustration style
- Black lines with grayscale shading
- CRISP, BOLD text for all labels
- White/light background
- Title at bottom: "${productName} — Joinery Details"
- Professional quality suitable for production use

Do NOT include:
- Full color
- The product photograph`;

  return prompt;
}

export function getValidationPrompt(
  productName: string,
  dimensions: Dimensions,
  view: ViewType,
  humanFeedback?: string
): string {
  // Joinery uses different validation
  if (view === "joinery") {
    return getJoineryValidationPrompt(productName, humanFeedback);
  }

  const allDims: Record<string, number> = {};

  if (view === "front" || view === "back" || view === "reference") {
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

  // Add sub-measurements for this view
  if (dimensions.subMeasurements) {
    const viewSubs = dimensions.subMeasurements.filter(
      (sm) => sm.views.includes(view) || (view === "reference" && sm.views.includes("front"))
    );
    for (const sm of viewSubs) {
      allDims[sm.name] = sm.value;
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

  // Decimal format check
  prompt += `\n\nDecimal format check: All numbers in the drawing MUST use a period (.) as the decimal separator, NEVER a comma. If you see "12,5cm" instead of "12.5cm", add it as an issue.`;

  // FFL check (for views with height)
  if (view !== "top") {
    prompt += `\n\nFinished Floor Line (FFL) check: The drawing MUST include a horizontal dashed line at the bottom labeled 'FFL'. If this line is missing, add "Missing Finished Floor Line (FFL)" to issues and set "passed" to false.`;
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

function getJoineryValidationPrompt(
  productName: string,
  humanFeedback?: string
): string {
  let prompt = `You are a quality control reviewer for technical joinery diagrams.

I am showing you a joinery detail diagram for "${productName}". Your job is to verify it contains proper joinery details.

Check for:
1. Callout bubbles/circles are present pointing to joint locations
2. Exploded/zoomed detail views are visible for each callout
3. Joint types are labeled (e.g., mortise & tenon, dowel, dovetail)
4. Leader lines connect callouts to the main drawing
5. Callouts are numbered sequentially
6. A legend/key is present`;

  if (humanFeedback) {
    prompt += `\n\nThe user specifically requested: "${humanFeedback}"
Verify that this feedback was incorporated.`;
  }

  prompt += `\n\nRespond with ONLY valid JSON (no markdown, no code fences):
{
  "passed": false,
  "labelsFound": [],
  "issues": [
    "Missing callout bubbles for joint details"
  ],
  "missingDimensions": []
}

Rules:
- "passed" is true ONLY if the diagram has at least 2 callout details with labeled joint types
- Use "issues" for any problems found
- "labelsFound" and "missingDimensions" can be empty arrays for joinery diagrams
- The diagram MUST include grayscale shading. If pure flat line art, add it as an issue`;

  return prompt;
}
