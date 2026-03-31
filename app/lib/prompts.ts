import { Dimensions, ViewType } from "./types";

function formatDimensions(dimensions: Dimensions, view: ViewType): string {
  const lines: string[] = [];

  if (view === "front" || view === "back") {
    lines.push(`- Overall Width: ${dimensions.width}mm`);
    lines.push(`- Overall Height: ${dimensions.height}mm`);
  } else if (view === "side") {
    lines.push(`- Overall Depth: ${dimensions.depth}mm`);
    lines.push(`- Overall Height: ${dimensions.height}mm`);
  }

  for (const [key, value] of Object.entries(dimensions.custom)) {
    lines.push(`- ${key}: ${value}mm`);
  }

  return lines.join("\n");
}

const VIEW_DESCRIPTIONS: Record<ViewType, string> = {
  front:
    "Front elevation — looking directly at the front face. Show the full width and height.",
  side: "Side elevation — looking at the product from the side. Show the full depth and height.",
  back: "Back elevation — looking at the back face. Show the full width and height from behind.",
};

export function getGenerationPrompt(
  view: ViewType,
  productName: string,
  dimensions: Dimensions,
  corrections?: string[],
  humanFeedback?: string
): string {
  const dimText = formatDimensions(dimensions, view);
  const viewDesc = VIEW_DESCRIPTIONS[view];

  let prompt = `You are a technical product illustrator. Using the provided product photo as reference, create a clean ${view} elevation drawing in a hand-sketched architectural style.

Product: ${productName}
View: ${viewDesc}

The drawing MUST include these exact dimensions as labeled dimension lines with arrows at both ends:
${dimText}

Style requirements:
- Clean line drawing with a hand-sketched quality (not photorealistic)
- White/light background
- Dimension lines with arrows at both ends and clear measurement labels
- All measurements must be labeled in millimeters (mm)
- Labels in a clean sans-serif font, large enough to read clearly
- Include a title at the bottom: "${productName} — ${view.charAt(0).toUpperCase() + view.slice(1)} Elevation"
- Professional technical drawing style suitable for client presentations`;

  if (humanFeedback) {
    prompt += `\n\nADDITIONAL REQUIREMENTS FROM USER:
${humanFeedback}`;
  }

  if (corrections && corrections.length > 0) {
    prompt += `\n\nCRITICAL CORRECTIONS from previous attempt — you MUST fix these:
${corrections.map((c) => `- ${c}`).join("\n")}

Pay special attention to these corrections. The dimension labels MUST exactly match the values specified above.`;
  }

  return prompt;
}

export function getValidationPrompt(
  productName: string,
  dimensions: Dimensions,
  view: ViewType,
  humanFeedback?: string
): string {
  const allDims: Record<string, number> = {};

  if (view === "front" || view === "back") {
    allDims["Overall Width"] = dimensions.width;
    allDims["Overall Height"] = dimensions.height;
  } else {
    allDims["Overall Depth"] = dimensions.depth;
    allDims["Overall Height"] = dimensions.height;
  }

  for (const [key, value] of Object.entries(dimensions.custom)) {
    allDims[key] = value;
  }

  const dimLines = Object.entries(allDims)
    .map(([k, v]) => `- ${k}: ${v}mm`)
    .join("\n");

  let prompt = `You are a quality control reviewer for technical product drawings.

I am showing you a ${view} elevation drawing of "${productName}". Your job is to read every dimension label visible in the drawing and verify it against the ground truth dimensions provided below.

Ground truth dimensions:
${dimLines}

${humanFeedback ? `Additional context from user: ${humanFeedback}\n` : ""}
Analyze the drawing carefully and respond with ONLY valid JSON in this exact format (no markdown, no code fences):
{
  "passed": true or false,
  "labelsFound": [
    {"label": "Overall Width", "valueInDrawing": "800mm", "expected": "800mm", "correct": true}
  ],
  "issues": [
    "Description of each issue found"
  ],
  "missingDimensions": ["list of expected dimensions not labeled in the drawing"]
}

Rules:
- "passed" should be true ONLY if ALL dimensions are present and correct
- If a dimension label is present but shows the wrong value, include it in "issues"
- If a dimension is missing entirely, include it in "missingDimensions"
- Be strict: the numbers must match exactly
- Ignore stylistic issues — only check dimensions and labels`;

  return prompt;
}
