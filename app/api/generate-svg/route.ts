import { NextRequest } from "next/server";
import {
  Dimensions,
  FurnitureComponent,
  ViewType,
  ExportResult,
} from "@/app/lib/types";
import { buildDrawingData, renderElevationSVG } from "@/app/lib/svg-renderer";
import { renderElevationDXF } from "@/app/lib/dxf-exporter";
import { validateComponents } from "@/app/lib/component-validator";

export async function POST(request: NextRequest) {
  const body = await request.json();

  const {
    productName,
    dimensions,
    components,
    views,
  } = body as {
    productName: string;
    dimensions: Dimensions;
    components: FurnitureComponent[];
    views?: ViewType[];
  };

  if (!productName || !dimensions || !components) {
    return new Response(
      JSON.stringify({
        error: "Missing required fields: productName, dimensions, components",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // Validate components before rendering
  const validation = validateComponents(components, dimensions);
  if (!validation.valid) {
    return new Response(
      JSON.stringify({
        error: "Component validation failed",
        issues: validation.issues,
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const viewsToRender: ViewType[] = views || ["front", "side", "back", "top"];

  const results: Record<string, ExportResult> = {};

  for (const view of viewsToRender) {
    const drawingData = buildDrawingData(
      view,
      productName,
      dimensions,
      components
    );

    const svg = renderElevationSVG(drawingData);
    const dxf = renderElevationDXF(drawingData);

    results[view] = { svg, dxf };
  }

  return new Response(
    JSON.stringify({
      results,
      validationWarnings: validation.issues.filter(
        (i) => i.severity === "warning"
      ),
    }),
    { headers: { "Content-Type": "application/json" } }
  );
}
