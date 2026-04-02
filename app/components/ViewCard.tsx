"use client";

import { useState } from "react";
import { ViewResult, ViewType, DebugLogEntry, VIEW_LABELS, Dimensions } from "@/app/lib/types";
import DebugPanel from "./DebugPanel";

interface ViewCardProps {
  result: ViewResult;
  onIterate: (view: ViewType) => void;
  onFeedback: (view: ViewType) => void;
  isIterating: boolean;
  debugEntries: DebugLogEntry[];
  pixelsPerCm?: number;
  dimensions?: Dimensions;
}

export default function ViewCard({
  result,
  onIterate,
  onFeedback,
  isIterating,
  debugEntries,
  pixelsPerCm,
  dimensions,
}: ViewCardProps) {
  const [showDetails, setShowDetails] = useState(false);
  const [showDebug, setShowDebug] = useState(false);

  const handleDownload = () => {
    const link = document.createElement("a");
    link.href = `data:image/png;base64,${result.imageBase64}`;
    link.download = `${result.view}-elevation.png`;
    link.click();
  };

  // Compute scale-consistent height constraint
  let scaleStyle: React.CSSProperties = {};
  if (pixelsPerCm && dimensions) {
    const view = result.view;
    if (view === "top") {
      // Top view: width and depth
      const targetHeight = dimensions.depth * pixelsPerCm;
      scaleStyle = { maxHeight: `${Math.min(targetHeight, 500)}px` };
    } else if (view === "joinery") {
      // Joinery: no scale constraint
    } else {
      // front, side, back, reference: height-based
      const targetHeight = dimensions.height * pixelsPerCm;
      scaleStyle = { maxHeight: `${Math.min(targetHeight, 500)}px` };
    }
  }

  return (
    <div className="border rounded-lg bg-white overflow-hidden">
      <div className="p-4 border-b bg-gray-50 flex items-center justify-between">
        <h3 className="font-semibold">{VIEW_LABELS[result.view]}</h3>
        <div className="flex items-center gap-2">
          {result.validation.passed ? (
            <span className="inline-flex items-center gap-1 text-sm text-green-700 bg-green-100 px-2 py-0.5 rounded">
              &#10003; Validated
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-sm text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
              &#9888; Issues remain
            </span>
          )}
          <span className="text-xs text-gray-700">
            {result.iterations} iteration{result.iterations > 1 ? "s" : ""}
          </span>
        </div>
      </div>

      {result.imageBase64 && (
        <div className="p-4">
          <div
            className="w-full overflow-hidden rounded border bg-white"
            style={scaleStyle}
          >
            <img
              src={`data:image/png;base64,${result.imageBase64}`}
              alt={`${result.view} elevation`}
              className="w-full h-full object-contain"
            />
          </div>
        </div>
      )}

      <div className="p-4 border-t space-y-3">
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={() => onIterate(result.view)}
            disabled={isIterating}
            className="px-3 py-1.5 text-sm border rounded hover:bg-gray-50 disabled:opacity-50"
          >
            {isIterating ? "Iterating..." : "One More Iteration"}
          </button>
          <button
            onClick={() => onFeedback(result.view)}
            disabled={isIterating}
            className="px-3 py-1.5 text-sm border rounded hover:bg-gray-50 disabled:opacity-50"
          >
            Add Feedback & Regenerate
          </button>
          <button
            onClick={handleDownload}
            className="px-3 py-1.5 text-sm bg-gray-900 text-white rounded hover:bg-gray-700"
          >
            Download
          </button>
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            {showDetails ? "Hide" : "Show"} validation details
          </button>
          {debugEntries.length > 0 && (
            <button
              onClick={() => setShowDebug(!showDebug)}
              className="text-sm text-blue-600 hover:text-blue-800"
            >
              {showDebug ? "Hide" : "Show"} debug log ({debugEntries.length})
            </button>
          )}
        </div>

        {showDetails && (
          <div className="text-sm space-y-2 bg-gray-50 rounded p-3">
            {result.validation.labelsFound.length > 0 && (
              <div>
                <p className="font-medium text-gray-700 mb-1">Labels found:</p>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-700">
                      <th className="pb-1">Label</th>
                      <th className="pb-1">In Drawing</th>
                      <th className="pb-1">Expected</th>
                      <th className="pb-1">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.validation.labelsFound.map((label, i) => (
                      <tr key={i}>
                        <td className="py-0.5">{label.label}</td>
                        <td>{label.valueInDrawing}</td>
                        <td>{label.expected}</td>
                        <td>
                          {label.correct ? (
                            <span className="text-green-600">&#10003;</span>
                          ) : (
                            <span className="text-red-600">&#10007;</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {result.validation.issues.length > 0 && (
              <div>
                <p className="font-medium text-gray-700 mb-1">Issues:</p>
                <ul className="text-xs text-red-700 space-y-1">
                  {result.validation.issues.map((issue, i) => (
                    <li key={i}>- {issue}</li>
                  ))}
                </ul>
              </div>
            )}
            {result.validation.missingDimensions.length > 0 && (
              <div>
                <p className="font-medium text-gray-700 mb-1">
                  Missing dimensions:
                </p>
                <ul className="text-xs text-amber-700 space-y-1">
                  {result.validation.missingDimensions.map((d, i) => (
                    <li key={i}>- {d}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {showDebug && (
          <div className="mt-2">
            <DebugPanel entries={debugEntries} />
          </div>
        )}
      </div>
    </div>
  );
}
