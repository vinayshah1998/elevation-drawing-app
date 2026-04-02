"use client";

import { useState } from "react";
import { ViewResult, ViewType, VIEW_LABELS } from "@/app/lib/types";

interface ApprovalGateProps {
  currentView: ViewType;
  result: ViewResult;
  approvedViews: Partial<Record<ViewType, ViewResult>>;
  onApprove: () => void;
  onReject: (feedback?: string) => void;
}

export default function ApprovalGate({
  currentView,
  result,
  approvedViews,
  onApprove,
  onReject,
}: ApprovalGateProps) {
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [showDetails, setShowDetails] = useState(false);

  const approvedViewList = Object.entries(approvedViews).filter(
    ([, v]) => v !== undefined
  ) as [ViewType, ViewResult][];

  return (
    <div className="space-y-6">
      {/* Approved views strip */}
      {approvedViewList.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-gray-700 mb-2">
            Approved Views ({approvedViewList.length})
          </h3>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {approvedViewList.map(([view, vr]) => (
              <div
                key={view}
                className="flex-shrink-0 w-32 border rounded bg-white"
              >
                <div className="aspect-[3/4] overflow-hidden rounded-t">
                  <img
                    src={`data:image/png;base64,${vr.imageBase64}`}
                    alt={`${view} elevation`}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="px-2 py-1 text-xs text-center text-gray-700 border-t bg-green-50">
                  {VIEW_LABELS[view]} &#10003;
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Current view for approval */}
      <div className="border rounded-lg bg-white overflow-hidden">
        <div className="p-4 border-b bg-gray-50 flex items-center justify-between">
          <h3 className="font-semibold text-lg">
            Review: {VIEW_LABELS[currentView]}
          </h3>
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
            <div className="aspect-[2/3] max-h-[60vh] w-full overflow-hidden rounded border bg-white mx-auto">
              <img
                src={`data:image/png;base64,${result.imageBase64}`}
                alt={`${currentView} elevation`}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        )}

        <div className="p-4 border-t space-y-3">
          {/* Action buttons */}
          <div className="flex gap-3 justify-center">
            <button
              onClick={onApprove}
              className="px-6 py-2.5 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-colors"
            >
              Approve & Continue
            </button>
            <button
              onClick={() => onReject()}
              className="px-6 py-2.5 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 transition-colors"
            >
              Reject & Regenerate
            </button>
            <button
              onClick={() => setShowFeedback(!showFeedback)}
              className="px-6 py-2.5 border border-gray-300 font-medium rounded-lg hover:bg-gray-50 transition-colors"
            >
              Add Feedback
            </button>
          </div>

          {/* Feedback input */}
          {showFeedback && (
            <div className="bg-gray-50 rounded-lg p-4 space-y-3">
              <label htmlFor="approval-feedback" className="block text-sm font-medium text-gray-700">
                What should be changed?
              </label>
              <textarea
                id="approval-feedback"
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                rows={3}
                placeholder="Describe what needs to be fixed..."
                className="w-full border rounded px-3 py-2 text-sm"
              />
              <button
                onClick={() => {
                  onReject(feedback);
                  setFeedback("");
                  setShowFeedback(false);
                }}
                disabled={!feedback.trim()}
                className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
              >
                Regenerate with Feedback
              </button>
            </div>
          )}

          {/* Validation details toggle */}
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            {showDetails ? "Hide" : "Show"} validation details
          </button>

          {showDetails && (
            <div className="text-sm space-y-2 bg-gray-50 rounded p-3">
              {result.validation.labelsFound.length > 0 && (
                <div>
                  <p className="font-medium text-gray-700 mb-1">
                    Labels found:
                  </p>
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
        </div>
      </div>
    </div>
  );
}
