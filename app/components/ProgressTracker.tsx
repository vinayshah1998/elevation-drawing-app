"use client";

import { useState } from "react";
import {
  ViewType,
  SSEEvent,
  DebugLogEntry,
  CrossValidationResult,
} from "@/app/lib/types";
import DebugPanel from "./DebugPanel";

interface ViewStatus {
  status: SSEEvent["status"];
  iteration: number;
  maxIterations: number;
  issues?: string[];
}

interface ProgressTrackerProps {
  viewStatuses: Record<ViewType, ViewStatus>;
  debugLogs: Record<ViewType, DebugLogEntry[]>;
  crossValidationStatus: "idle" | "validating" | "passed" | "failed";
  crossValidationResult: CrossValidationResult | null;
}

const VIEW_LABELS: Record<ViewType, string> = {
  front: "Front Elevation",
  side: "Side Elevation",
  back: "Back Elevation",
  top: "Top Elevation",
};

export default function ProgressTracker({
  viewStatuses,
  debugLogs,
  crossValidationStatus,
  crossValidationResult,
}: ProgressTrackerProps) {
  const [debugOpen, setDebugOpen] = useState<Record<ViewType, boolean>>({
    front: false,
    side: false,
    back: false,
    top: false,
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(["front", "side", "back", "top"] as ViewType[]).map((view) => {
          const vs = viewStatuses[view];
          return (
            <div key={view} className="border rounded-lg p-4 bg-white">
              <h3 className="font-semibold mb-2">{VIEW_LABELS[view]}</h3>
              <div className="flex items-center gap-2">
                {vs.status === "complete" ? (
                  <span className="text-green-600 text-lg">&#10003;</span>
                ) : vs.status === "error" ? (
                  <span className="text-red-600 text-lg">&#10007;</span>
                ) : (
                  <span className="inline-block w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                )}
                <span className="text-sm text-gray-800">
                  {vs.status === "generating" &&
                    `Generating... (attempt ${vs.iteration}/${vs.maxIterations})`}
                  {vs.status === "validating" &&
                    `Validating... (attempt ${vs.iteration}/${vs.maxIterations})`}
                  {vs.status === "issues_found" &&
                    `Fixing issues (attempt ${vs.iteration}/${vs.maxIterations})`}
                  {vs.status === "complete" &&
                    `Done in ${vs.iteration} iteration${vs.iteration > 1 ? "s" : ""}`}
                  {vs.status === "error" && "Error occurred"}
                </span>
              </div>
              {vs.status === "issues_found" && vs.issues && (
                <ul className="mt-2 text-xs text-amber-700 space-y-1">
                  {vs.issues.slice(0, 3).map((issue, i) => (
                    <li key={i}>- {issue}</li>
                  ))}
                </ul>
              )}

              {debugLogs[view].length > 0 && (
                <div className="mt-3">
                  <button
                    onClick={() =>
                      setDebugOpen((prev) => ({
                        ...prev,
                        [view]: !prev[view],
                      }))
                    }
                    className="text-xs text-blue-600 hover:text-blue-800"
                  >
                    {debugOpen[view] ? "Hide" : "View"} Debug Log (
                    {debugLogs[view].length})
                  </button>
                  {debugOpen[view] && (
                    <div className="mt-2">
                      <DebugPanel entries={debugLogs[view]} />
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {crossValidationStatus !== "idle" && (
        <div className="border rounded-lg p-4 bg-white">
          <div className="flex items-center gap-2">
            {crossValidationStatus === "validating" && (
              <>
                <span className="inline-block w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm text-gray-800">
                  Cross-validating all 4 views for consistency...
                </span>
              </>
            )}
            {crossValidationStatus === "passed" && (
              <>
                <span className="text-green-600 text-lg">&#10003;</span>
                <span className="text-sm text-green-700">
                  Cross-validation passed — all views are consistent
                </span>
              </>
            )}
            {crossValidationStatus === "failed" && (
              <>
                <span className="text-amber-600 text-lg">&#9888;</span>
                <span className="text-sm text-amber-700">
                  Cross-validation found inconsistencies
                </span>
              </>
            )}
          </div>
          {crossValidationStatus === "failed" && crossValidationResult && (
            <div className="mt-2">
              {crossValidationResult.overallIssues.length > 0 && (
                <ul className="text-xs text-amber-700 space-y-1">
                  {crossValidationResult.overallIssues.map((issue, i) => (
                    <li key={i}>- {issue}</li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-gray-700 mt-1">
                Re-generating affected views...
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
