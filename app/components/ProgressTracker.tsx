"use client";

import { useState } from "react";
import {
  ViewType,
  ViewStatus,
  DebugLogEntry,
  CrossValidationResult,
  VIEW_LABELS,
  VIEW_SEQUENCE,
} from "@/app/lib/types";
import DebugPanel from "./DebugPanel";

interface ProgressTrackerProps {
  viewStatuses: Partial<Record<ViewType, ViewStatus>>;
  debugLogs: Partial<Record<ViewType, DebugLogEntry[]>>;
  crossValidationStatus: "idle" | "validating" | "passed" | "failed";
  crossValidationResult: CrossValidationResult | null;
  currentView?: ViewType;
}

export default function ProgressTracker({
  viewStatuses,
  debugLogs,
  crossValidationStatus,
  crossValidationResult,
  currentView,
}: ProgressTrackerProps) {
  const [debugOpen, setDebugOpen] = useState<Partial<Record<ViewType, boolean>>>({});

  // Only show views that have a status
  const activeViews = VIEW_SEQUENCE.filter((v) => viewStatuses[v] !== undefined);

  return (
    <div className="space-y-4">
      {/* View sequence indicator */}
      <div className="flex items-center gap-1 justify-center flex-wrap">
        {VIEW_SEQUENCE.map((view, idx) => {
          const vs = viewStatuses[view];
          const isActive = view === currentView;
          const isComplete = vs?.status === "complete";
          const hasError = vs?.status === "error";

          return (
            <div key={view} className="flex items-center gap-1">
              <div
                className={`px-3 py-1 rounded-full text-xs font-medium ${
                  isActive
                    ? "bg-blue-600 text-white"
                    : isComplete
                      ? "bg-green-100 text-green-700"
                      : hasError
                        ? "bg-red-100 text-red-700"
                        : vs
                          ? "bg-gray-200 text-gray-700"
                          : "bg-gray-100 text-gray-400"
                }`}
              >
                {isComplete && "&#10003; "}
                {VIEW_LABELS[view]}
              </div>
              {idx < VIEW_SEQUENCE.length - 1 && (
                <span className="text-gray-300">&#8594;</span>
              )}
            </div>
          );
        })}
      </div>

      {/* Active view cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {activeViews.map((view) => {
          const vs = viewStatuses[view]!;
          const logs = debugLogs[view] || [];
          return (
            <div key={view} className="border rounded-lg p-4 bg-white">
              <h3 className="font-semibold mb-2">{VIEW_LABELS[view]}</h3>
              <div className="flex items-center gap-2">
                {vs.status === "complete" ? (
                  <span className="text-green-600 text-lg">&#10003;</span>
                ) : vs.status === "error" ? (
                  <span className="text-red-600 text-lg">&#10007;</span>
                ) : vs.status === "awaiting_approval" ? (
                  <span className="text-blue-600 text-lg">&#9632;</span>
                ) : vs.status === "approved" ? (
                  <span className="text-green-600 text-lg">&#10003;</span>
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
                  {vs.status === "awaiting_approval" && "Awaiting your approval"}
                  {vs.status === "approved" && "Approved"}
                  {vs.status === "detecting_submeasurements" &&
                    "Detecting sub-measurements..."}
                </span>
              </div>
              {vs.status === "issues_found" && vs.issues && (
                <ul className="mt-2 text-xs text-amber-700 space-y-1">
                  {vs.issues.slice(0, 3).map((issue, i) => (
                    <li key={i}>- {issue}</li>
                  ))}
                </ul>
              )}

              {logs.length > 0 && (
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
                    {debugOpen[view] ? "Hide" : "View"} Debug Log ({logs.length})
                  </button>
                  {debugOpen[view] && (
                    <div className="mt-2">
                      <DebugPanel entries={logs} />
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
                  Cross-validating views for consistency...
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
            </div>
          )}
        </div>
      )}
    </div>
  );
}
