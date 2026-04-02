"use client";

import { ViewResult, ViewType, DebugLogEntry, VIEW_SEQUENCE, Dimensions } from "@/app/lib/types";
import ViewCard from "./ViewCard";

interface ResultsDisplayProps {
  results: Partial<Record<ViewType, ViewResult | null>>;
  onIterate: (view: ViewType) => void;
  onFeedback: (view: ViewType) => void;
  iteratingView: ViewType | null;
  debugLogs: Partial<Record<ViewType, DebugLogEntry[]>>;
  dimensions?: Dimensions;
}

export default function ResultsDisplay({
  results,
  onIterate,
  onFeedback,
  iteratingView,
  debugLogs,
  dimensions,
}: ResultsDisplayProps) {
  const completedViews = VIEW_SEQUENCE.filter(
    (v) => results[v] !== null && results[v] !== undefined
  );

  // Compute scale factor for consistent rendering
  let pixelsPerCm: number | undefined;
  if (dimensions) {
    const maxDim = Math.max(dimensions.height, dimensions.depth, dimensions.width);
    if (maxDim > 0) {
      // Target ~400px for the largest dimension
      pixelsPerCm = 400 / maxDim;
    }
  }

  const handleDownloadAll = async () => {
    for (const view of completedViews) {
      const result = results[view];
      if (result?.imageBase64) {
        const link = document.createElement("a");
        link.href = `data:image/png;base64,${result.imageBase64}`;
        link.download = `${view}-elevation.png`;
        link.click();
        await new Promise((r) => setTimeout(r, 300));
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Elevation Drawings</h2>
        <button
          onClick={handleDownloadAll}
          className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-700"
        >
          Download All
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {completedViews.map((view) => {
          const result = results[view]!;
          return (
            <ViewCard
              key={view}
              result={result}
              onIterate={onIterate}
              onFeedback={onFeedback}
              isIterating={iteratingView === view}
              debugEntries={debugLogs[view] || []}
              pixelsPerCm={pixelsPerCm}
              dimensions={dimensions}
            />
          );
        })}
      </div>
    </div>
  );
}
