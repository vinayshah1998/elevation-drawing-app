"use client";

import { ViewResult, ViewType, DebugLogEntry } from "@/app/lib/types";
import ViewCard from "./ViewCard";

interface ResultsDisplayProps {
  results: Record<ViewType, ViewResult | null>;
  onIterate: (view: ViewType) => void;
  onFeedback: (view: ViewType) => void;
  iteratingView: ViewType | null;
  debugLogs: Record<ViewType, DebugLogEntry[]>;
}

export default function ResultsDisplay({
  results,
  onIterate,
  onFeedback,
  iteratingView,
  debugLogs,
}: ResultsDisplayProps) {
  const completedViews = (["front", "side", "back", "top"] as ViewType[]).filter(
    (v) => results[v] !== null
  );

  const handleDownloadAll = async () => {
    for (const view of completedViews) {
      const result = results[view];
      if (result?.imageBase64) {
        const link = document.createElement("a");
        link.href = `data:image/png;base64,${result.imageBase64}`;
        link.download = `${view}-elevation.png`;
        link.click();
        // Small delay between downloads to avoid browser blocking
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
              debugEntries={debugLogs[view]}
            />
          );
        })}
      </div>
    </div>
  );
}
