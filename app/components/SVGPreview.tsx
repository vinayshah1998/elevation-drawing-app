"use client";

import { ViewType, VIEW_LABELS, ExportResult } from "@/app/lib/types";

interface SVGPreviewProps {
  results: Record<string, ExportResult>;
}

export default function SVGPreview({ results }: SVGPreviewProps) {
  const views = Object.keys(results) as ViewType[];

  const handleDownload = (view: ViewType, format: "svg" | "dxf") => {
    const data = results[view];
    if (!data) return;

    const content = format === "svg" ? data.svg : data.dxf;
    const mimeType = format === "svg" ? "image/svg+xml" : "application/dxf";
    const ext = format;

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${view}-elevation.${ext}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAll = async (format: "svg" | "dxf") => {
    for (const view of views) {
      handleDownload(view as ViewType, format);
      await new Promise((r) => setTimeout(r, 300));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Technical Elevation Drawings</h2>
        <div className="flex gap-2">
          <button
            onClick={() => handleDownloadAll("svg")}
            className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-700"
          >
            Download All SVG
          </button>
          <button
            onClick={() => handleDownloadAll("dxf")}
            className="px-4 py-2 text-sm bg-blue-700 text-white rounded hover:bg-blue-600"
          >
            Download All DXF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {views.map((view) => {
          const data = results[view];
          if (!data) return null;

          return (
            <div key={view} className="border rounded-lg bg-white overflow-hidden">
              <div className="p-4 border-b bg-gray-50 flex items-center justify-between">
                <h3 className="font-semibold">{VIEW_LABELS[view as ViewType] || view}</h3>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleDownload(view as ViewType, "svg")}
                    className="px-3 py-1.5 text-xs border rounded hover:bg-gray-100"
                  >
                    SVG
                  </button>
                  <button
                    onClick={() => handleDownload(view as ViewType, "dxf")}
                    className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded hover:bg-blue-500"
                  >
                    DXF
                  </button>
                </div>
              </div>

              <div className="p-4">
                <div
                  className="w-full overflow-hidden rounded border bg-white"
                  dangerouslySetInnerHTML={{ __html: data.svg }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
