import { ElevationDrawingData } from "./types";

/**
 * Renders an elevation drawing to DXF format.
 * Uses raw DXF string generation (AC1015 / AutoCAD 2000 format)
 * to avoid external dependencies while maintaining broad CAD compatibility.
 * Scale: 1 DXF unit = 1 cm (real-world scale).
 */
export function renderElevationDXF(data: ElevationDrawingData): string {
  const w = data.overallWidth;  // cm
  const h = data.overallHeight; // cm

  const sections: string[] = [];

  // HEADER section
  sections.push(headerSection(w, h));

  // TABLES section (layers, text styles, dimension styles)
  sections.push(tablesSection());

  // ENTITIES section
  sections.push(entitiesSection(data, w, h));

  // EOF
  sections.push("0\nEOF\n");

  return sections.join("");
}

function headerSection(w: number, h: number): string {
  return `0
SECTION
2
HEADER
9
$ACADVER
1
AC1015
9
$INSUNITS
70
5
9
$EXTMIN
10
-50.0
20
-50.0
9
$EXTMAX
10
${w + 50}
20
${h + 50}
0
ENDSEC
`;
}

function tablesSection(): string {
  return `0
SECTION
2
TABLES
0
TABLE
2
LAYER
0
LAYER
2
OUTLINE
70
0
62
7
6
CONTINUOUS
0
LAYER
2
DIMENSIONS
70
0
62
1
6
CONTINUOUS
0
LAYER
2
SUB_DIMENSIONS
70
0
62
3
6
CONTINUOUS
0
LAYER
2
TEXT
70
0
62
7
6
CONTINUOUS
0
LAYER
2
REFERENCE
70
0
62
8
6
DASHED
0
ENDTAB
0
TABLE
2
STYLE
0
STYLE
2
STANDARD
70
0
40
0.0
41
1.0
3
arial.ttf
0
ENDTAB
0
ENDSEC
`;
}

function entitiesSection(
  data: ElevationDrawingData,
  w: number,
  h: number
): string {
  const lines: string[] = [];
  lines.push("0\nSECTION\n2\nENTITIES\n");

  // Product outline rectangle
  lines.push(dxfLine("OUTLINE", 0, 0, w, 0));
  lines.push(dxfLine("OUTLINE", w, 0, w, h));
  lines.push(dxfLine("OUTLINE", w, h, 0, h));
  lines.push(dxfLine("OUTLINE", 0, h, 0, 0));

  // Dimension annotations
  // Track offset per side for stacking
  const sideOffsets: Record<string, number> = {
    left: 0, right: 0, top: 0, bottom: 0,
  };
  const DIM_SPACING = 15; // cm spacing between stacked dimensions

  // Sort: sub-measurements first (closer to outline), overall outermost
  const sorted = [...data.annotations].sort((a, b) => {
    if (a.isOverall && !b.isOverall) return 1;
    if (!a.isOverall && b.isOverall) return -1;
    return 0;
  });

  for (const ann of sorted) {
    const isVertical = ann.side === "left" || ann.side === "right";
    sideOffsets[ann.side] += DIM_SPACING;
    const offset = sideOffsets[ann.side];
    const layer = ann.isOverall ? "DIMENSIONS" : "SUB_DIMENSIONS";

    if (isVertical) {
      // Vertical dimension (height measurements)
      const x = ann.side === "left" ? -offset : w + offset;
      const y1 = ann.startY * h; // startY already in 0-1 where 0=bottom
      const y2 = ann.endY * h;

      // For overall annotations, startY=1 means top, endY=0 means bottom
      // but in DXF, Y increases upward, so we need to map correctly
      const actualY1 = isOverallVertical(ann) ? 0 : y1 * h / h;
      const actualY2 = isOverallVertical(ann) ? h : y2 * h / h;

      const pyBottom = Math.min(y1, y2) * h;
      const pyTop = Math.max(y1, y2) * h;

      // Extension lines
      const extStartX = ann.side === "left" ? 0 : w;
      lines.push(dxfLine(layer, extStartX, y1 * h, x, y1 * h));
      lines.push(dxfLine(layer, extStartX, y2 * h, x, y2 * h));

      // Dimension line
      lines.push(dxfLine(layer, x, y1 * h, x, y2 * h));

      // Label text
      const midY = ((y1 + y2) / 2) * h;
      const textX = ann.side === "left" ? x - 2 : x + 2;
      lines.push(dxfText("TEXT", textX, midY + 1, 2.5, `${ann.valueCm}cm`));
      lines.push(dxfText("TEXT", textX, midY - 3, 1.8, ann.label));
    } else {
      // Horizontal dimension (width/depth measurements)
      const y = ann.side === "top" ? h + offset : -offset;
      const x1 = ann.startX * w;
      const x2 = ann.endX * w;

      // Extension lines
      const extStartY = ann.side === "top" ? h : 0;
      lines.push(dxfLine(layer, x1, extStartY, x1, y));
      lines.push(dxfLine(layer, x2, extStartY, x2, y));

      // Dimension line
      lines.push(dxfLine(layer, x1, y, x2, y));

      // Label text
      const midX = (x1 + x2) / 2;
      const textY = ann.side === "top" ? y + 2 : y - 4;
      lines.push(dxfText("TEXT", midX, textY + 1, 2.5, `${ann.valueCm}cm`));
      lines.push(dxfText("TEXT", midX, textY - 2, 1.8, ann.label));
    }

    // Reference lines for sub-measurements (dashed lines across the drawing)
    if (!ann.isOverall) {
      if (isVertical) {
        if (ann.startY > 0 && ann.startY < 1) {
          lines.push(dxfLine("REFERENCE", 0, ann.startY * h, w, ann.startY * h));
        }
        if (ann.endY > 0 && ann.endY < 1) {
          lines.push(dxfLine("REFERENCE", 0, ann.endY * h, w, ann.endY * h));
        }
      } else {
        if (ann.startX > 0 && ann.startX < 1) {
          lines.push(dxfLine("REFERENCE", ann.startX * w, 0, ann.startX * w, h));
        }
        if (ann.endX > 0 && ann.endX < 1) {
          lines.push(dxfLine("REFERENCE", ann.endX * w, 0, ann.endX * w, h));
        }
      }
    }
  }

  // Title text
  const viewLabel = data.view.charAt(0).toUpperCase() + data.view.slice(1);
  lines.push(
    dxfText("TEXT", w / 2, -30, 4, `${data.productName} — ${viewLabel} Elevation`)
  );

  lines.push("0\nENDSEC\n");
  return lines.join("");
}

function isOverallVertical(ann: { startY: number; endY: number; isOverall: boolean }): boolean {
  return ann.isOverall && ((ann.startY === 1 && ann.endY === 0) || (ann.startY === 0 && ann.endY === 1));
}

function dxfLine(
  layer: string,
  x1: number, y1: number,
  x2: number, y2: number
): string {
  return `0
LINE
8
${layer}
10
${x1.toFixed(2)}
20
${y1.toFixed(2)}
11
${x2.toFixed(2)}
21
${y2.toFixed(2)}
`;
}

function dxfText(
  layer: string,
  x: number, y: number,
  height: number,
  content: string
): string {
  return `0
TEXT
8
${layer}
10
${x.toFixed(2)}
20
${y.toFixed(2)}
40
${height.toFixed(2)}
1
${content}
72
1
11
${x.toFixed(2)}
21
${y.toFixed(2)}
`;
}
