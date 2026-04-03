import {
  DimensionAnnotation,
  Dimensions,
  ElevationDrawingData,
  FurnitureComponent,
  ViewType,
} from "./types";

// Layout constants
const CANVAS_W = 800;
const CANVAS_H = 1100;
const MARGIN = 120; // space for dimension lines outside the product outline
const DIM_SPACING = 35; // spacing between stacked dimension lines
const ARROW_SIZE = 8;
const FONT_SIZE = 13;
const TITLE_FONT_SIZE = 16;
const EXTENSION_GAP = 4; // gap between outline and start of extension line
const EXTENSION_OVERSHOOT = 8; // how far extension line extends past dimension line

/** Build ElevationDrawingData from dimensions + components for a given view */
export function buildDrawingData(
  view: ViewType,
  productName: string,
  dimensions: Dimensions,
  components: FurnitureComponent[]
): ElevationDrawingData {
  const { overallWidth, overallHeight } = getViewDimensions(view, dimensions);

  const annotations: DimensionAnnotation[] = [];

  // Overall dimensions
  if (view === "front" || view === "back") {
    annotations.push(makeOverallAnnotation("Width", dimensions.width, "bottom"));
    annotations.push(makeOverallAnnotation("Height", dimensions.height, "left"));
  } else if (view === "side") {
    annotations.push(makeOverallAnnotation("Depth", dimensions.depth, "bottom"));
    annotations.push(makeOverallAnnotation("Height", dimensions.height, "left"));
  } else {
    annotations.push(makeOverallAnnotation("Width", dimensions.width, "bottom"));
    annotations.push(makeOverallAnnotation("Depth", dimensions.depth, "left"));
  }

  // Custom overall dimensions
  for (const [key, value] of Object.entries(dimensions.custom)) {
    annotations.push(makeOverallAnnotation(key, value, "right"));
  }

  // Sub-component annotations
  const viewComponents = components.filter((c) => c.visibleInViews.includes(view));

  // Group by measurement type to determine side placement
  const heightComps = viewComponents.filter((c) => c.measurementType === "height");
  const widthComps = viewComponents.filter((c) => c.measurementType === "width");
  const depthComps = viewComponents.filter((c) => c.measurementType === "depth");

  // Height sub-measurements go on the right side (overall height is on the left)
  for (const comp of heightComps) {
    if (view === "top") continue; // height not visible in top view
    annotations.push({
      label: comp.label,
      valueCm: comp.valueCm,
      startX: 1,
      startY: 1 - comp.startProportion,
      endX: 1,
      endY: 1 - comp.endProportion,
      side: "right",
      isOverall: false,
    });
  }

  // Width sub-measurements go on top (overall width is on the bottom)
  for (const comp of widthComps) {
    if (view === "side") continue; // width not directly visible in side view
    annotations.push({
      label: comp.label,
      valueCm: comp.valueCm,
      startX: comp.startProportion,
      startY: 0,
      endX: comp.endProportion,
      endY: 0,
      side: "top",
      isOverall: false,
    });
  }

  // Depth sub-measurements
  for (const comp of depthComps) {
    if (view === "front" || view === "back") continue;
    if (view === "side") {
      // depth shown as horizontal in side view
      annotations.push({
        label: comp.label,
        valueCm: comp.valueCm,
        startX: comp.startProportion,
        startY: 0,
        endX: comp.endProportion,
        endY: 0,
        side: "top",
        isOverall: false,
      });
    } else {
      // top view: depth on left (vertical axis)
      annotations.push({
        label: comp.label,
        valueCm: comp.valueCm,
        startX: 0,
        startY: comp.startProportion,
        endX: 0,
        endY: comp.endProportion,
        side: "right",
        isOverall: false,
      });
    }
  }

  return { view, productName, overallWidth, overallHeight, annotations };
}

function getViewDimensions(
  view: ViewType,
  dimensions: Dimensions
): { overallWidth: number; overallHeight: number } {
  switch (view) {
    case "front":
    case "back":
      return { overallWidth: dimensions.width, overallHeight: dimensions.height };
    case "side":
      return { overallWidth: dimensions.depth, overallHeight: dimensions.height };
    case "top":
      return { overallWidth: dimensions.width, overallHeight: dimensions.depth };
  }
}

function makeOverallAnnotation(
  label: string,
  valueCm: number,
  side: "left" | "right" | "top" | "bottom"
): DimensionAnnotation {
  const isVertical = side === "left" || side === "right";
  return {
    label,
    valueCm,
    startX: isVertical ? (side === "left" ? 0 : 1) : 0,
    startY: isVertical ? 1 : (side === "top" ? 0 : 1),
    endX: isVertical ? (side === "left" ? 0 : 1) : 1,
    endY: isVertical ? 0 : (side === "top" ? 0 : 1),
    side,
    isOverall: true,
  };
}

/** Render an elevation drawing to SVG string */
export function renderElevationSVG(data: ElevationDrawingData): string {
  // Drawing area (inside margins)
  const drawX = MARGIN;
  const drawY = MARGIN;
  const drawW = CANVAS_W - 2 * MARGIN;
  const drawH = CANVAS_H - 2 * MARGIN - 40; // reserve space for title

  const parts: string[] = [];

  // SVG header
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_W} ${CANVAS_H}" width="${CANVAS_W}" height="${CANVAS_H}">`
  );
  parts.push(`<defs>
    <style>
      .dim-text { font-family: 'Helvetica Neue', Arial, sans-serif; font-size: ${FONT_SIZE}px; font-weight: 600; fill: #1a1a1a; }
      .dim-line { stroke: #333; stroke-width: 1; fill: none; }
      .ext-line { stroke: #666; stroke-width: 0.5; fill: none; }
      .outline { stroke: #222; stroke-width: 1.5; fill: #f5f5f0; }
      .title-text { font-family: 'Helvetica Neue', Arial, sans-serif; font-size: ${TITLE_FONT_SIZE}px; font-weight: 700; fill: #1a1a1a; text-anchor: middle; }
      .sub-line { stroke: #888; stroke-width: 0.5; stroke-dasharray: 4,3; }
    </style>
  </defs>`);

  // White background
  parts.push(`<rect width="${CANVAS_W}" height="${CANVAS_H}" fill="white"/>`);

  // Product outline rectangle
  if (data.outlineImageBase64) {
    parts.push(
      `<image x="${drawX}" y="${drawY}" width="${drawW}" height="${drawH}" href="data:image/png;base64,${data.outlineImageBase64}" preserveAspectRatio="xMidYMid meet"/>`
    );
  }
  parts.push(
    `<rect x="${drawX}" y="${drawY}" width="${drawW}" height="${drawH}" class="outline"/>`
  );

  // Group annotations by side and sort: overall first, then sub-measurements
  const bySide: Record<string, DimensionAnnotation[]> = {
    left: [], right: [], top: [], bottom: [],
  };
  for (const ann of data.annotations) {
    bySide[ann.side].push(ann);
  }

  // Render each side's annotations
  for (const side of ["left", "right", "top", "bottom"] as const) {
    const anns = bySide[side];
    // Sort: overall dimensions outermost (higher offset index)
    const sorted = [...anns].sort((a, b) => {
      if (a.isOverall && !b.isOverall) return 1;
      if (!a.isOverall && b.isOverall) return -1;
      return 0;
    });

    for (let i = 0; i < sorted.length; i++) {
      const ann = sorted[i];
      const offset = (i + 1) * DIM_SPACING;
      parts.push(renderAnnotation(ann, side, offset, drawX, drawY, drawW, drawH));
    }
  }

  // Render dashed reference lines for sub-measurements across the drawing
  for (const ann of data.annotations) {
    if (ann.isOverall) continue;
    parts.push(renderReferenceLine(ann, drawX, drawY, drawW, drawH));
  }

  // Title
  const viewLabel =
    data.view.charAt(0).toUpperCase() + data.view.slice(1);
  parts.push(
    `<text x="${CANVAS_W / 2}" y="${CANVAS_H - 15}" class="title-text">${escapeXml(data.productName)} — ${viewLabel} Elevation</text>`
  );

  parts.push("</svg>");
  return parts.join("\n");
}

function renderAnnotation(
  ann: DimensionAnnotation,
  side: "left" | "right" | "top" | "bottom",
  offset: number,
  drawX: number,
  drawY: number,
  drawW: number,
  drawH: number
): string {
  const parts: string[] = [];
  const isVertical = side === "left" || side === "right";

  if (isVertical) {
    // Vertical dimension line (for heights)
    const x =
      side === "left" ? drawX - offset : drawX + drawW + offset;

    // Map proportions to pixel positions (Y: 0=bottom, 1=top in data, but SVG Y is inverted)
    const y1 = drawY + drawH - ann.startY * drawH; // start (bottom)
    const y2 = drawY + drawH - ann.endY * drawH;   // end (top)

    const extX1 = side === "left" ? drawX - EXTENSION_GAP : drawX + drawW + EXTENSION_GAP;
    const extX2 = side === "left" ? x - EXTENSION_OVERSHOOT : x + EXTENSION_OVERSHOOT;

    // Extension lines
    parts.push(`<line x1="${extX1}" y1="${y1}" x2="${extX2}" y2="${y1}" class="ext-line"/>`);
    parts.push(`<line x1="${extX1}" y1="${y2}" x2="${extX2}" y2="${y2}" class="ext-line"/>`);

    // Dimension line
    parts.push(`<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" class="dim-line"/>`);

    // Arrows
    parts.push(renderArrow(x, y1, "down"));
    parts.push(renderArrow(x, y2, "up"));

    // Text (rotated, centered on the line)
    const midY = (y1 + y2) / 2;
    const textX = side === "left" ? x - 8 : x + 8;
    const anchor = side === "left" ? "end" : "start";
    parts.push(
      `<text x="${textX}" y="${midY}" class="dim-text" text-anchor="${anchor}" dominant-baseline="central">${ann.valueCm}cm</text>`
    );
    // Label below the value
    parts.push(
      `<text x="${textX}" y="${midY + FONT_SIZE + 2}" class="dim-text" text-anchor="${anchor}" dominant-baseline="central" style="font-size:${FONT_SIZE - 2}px;font-weight:400;fill:#555">${escapeXml(ann.label)}</text>`
    );
  } else {
    // Horizontal dimension line (for widths/depths)
    const y =
      side === "top" ? drawY - offset : drawY + drawH + offset;

    const x1 = drawX + ann.startX * drawW;
    const x2 = drawX + ann.endX * drawW;

    const extY1 = side === "top" ? drawY - EXTENSION_GAP : drawY + drawH + EXTENSION_GAP;
    const extY2 = side === "top" ? y - EXTENSION_OVERSHOOT : y + EXTENSION_OVERSHOOT;

    // Extension lines
    parts.push(`<line x1="${x1}" y1="${extY1}" x2="${x1}" y2="${extY2}" class="ext-line"/>`);
    parts.push(`<line x1="${x2}" y1="${extY1}" x2="${x2}" y2="${extY2}" class="ext-line"/>`);

    // Dimension line
    parts.push(`<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" class="dim-line"/>`);

    // Arrows
    parts.push(renderArrow(x1, y, "left"));
    parts.push(renderArrow(x2, y, "right"));

    // Text
    const midX = (x1 + x2) / 2;
    const textY = side === "top" ? y - 6 : y + FONT_SIZE + 4;
    parts.push(
      `<text x="${midX}" y="${textY}" class="dim-text" text-anchor="middle">${ann.valueCm}cm</text>`
    );
    parts.push(
      `<text x="${midX}" y="${textY + FONT_SIZE + 1}" class="dim-text" text-anchor="middle" style="font-size:${FONT_SIZE - 2}px;font-weight:400;fill:#555">${escapeXml(ann.label)}</text>`
    );
  }

  return parts.join("\n");
}

function renderReferenceLine(
  ann: DimensionAnnotation,
  drawX: number,
  drawY: number,
  drawW: number,
  drawH: number
): string {
  const parts: string[] = [];
  const isVertical = ann.side === "left" || ann.side === "right";

  if (isVertical) {
    // Horizontal dashed lines across the drawing at the measurement points
    const y1 = drawY + drawH - ann.startY * drawH;
    const y2 = drawY + drawH - ann.endY * drawH;
    if (ann.startY > 0 && ann.startY < 1) {
      parts.push(`<line x1="${drawX}" y1="${y1}" x2="${drawX + drawW}" y2="${y1}" class="sub-line"/>`);
    }
    if (ann.endY > 0 && ann.endY < 1) {
      parts.push(`<line x1="${drawX}" y1="${y2}" x2="${drawX + drawW}" y2="${y2}" class="sub-line"/>`);
    }
  } else {
    // Vertical dashed lines
    const x1 = drawX + ann.startX * drawW;
    const x2 = drawX + ann.endX * drawW;
    if (ann.startX > 0 && ann.startX < 1) {
      parts.push(`<line x1="${x1}" y1="${drawY}" x2="${x1}" y2="${drawY + drawH}" class="sub-line"/>`);
    }
    if (ann.endX > 0 && ann.endX < 1) {
      parts.push(`<line x1="${x2}" y1="${drawY}" x2="${x2}" y2="${drawY + drawH}" class="sub-line"/>`);
    }
  }

  return parts.join("\n");
}

function renderArrow(
  x: number,
  y: number,
  direction: "up" | "down" | "left" | "right"
): string {
  const s = ARROW_SIZE;
  let points: string;
  switch (direction) {
    case "up":
      points = `${x},${y} ${x - s / 2},${y + s} ${x + s / 2},${y + s}`;
      break;
    case "down":
      points = `${x},${y} ${x - s / 2},${y - s} ${x + s / 2},${y - s}`;
      break;
    case "left":
      points = `${x},${y} ${x + s},${y - s / 2} ${x + s},${y + s / 2}`;
      break;
    case "right":
      points = `${x},${y} ${x - s},${y - s / 2} ${x - s},${y + s / 2}`;
      break;
  }
  return `<polygon points="${points}" fill="#333"/>`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
