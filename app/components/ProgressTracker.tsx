"use client";

import { ViewType, SSEEvent } from "@/app/lib/types";

interface ViewStatus {
  status: SSEEvent["status"];
  iteration: number;
  maxIterations: number;
  issues?: string[];
}

interface ProgressTrackerProps {
  viewStatuses: Record<ViewType, ViewStatus>;
}

const VIEW_LABELS: Record<ViewType, string> = {
  front: "Front Elevation",
  side: "Side Elevation",
  back: "Back Elevation",
};

export default function ProgressTracker({
  viewStatuses,
}: ProgressTrackerProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {(["front", "side", "back"] as ViewType[]).map((view) => {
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
              <span className="text-sm text-gray-600">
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
          </div>
        );
      })}
    </div>
  );
}
