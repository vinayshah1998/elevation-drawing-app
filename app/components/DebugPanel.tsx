"use client";

import { useState } from "react";
import { DebugLogEntry } from "@/app/lib/types";

interface DebugPanelProps {
  entries: DebugLogEntry[];
}

export default function DebugPanel({ entries }: DebugPanelProps) {
  const [expandedSections, setExpandedSections] = useState<
    Record<string, boolean>
  >({});

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (entries.length === 0) {
    return (
      <p className="text-xs text-gray-600 italic">No debug logs yet.</p>
    );
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => {
        const prefix = `iter-${entry.iteration}`;
        return (
          <div
            key={`${entry.iteration}-${entry.timestamp}`}
            className="border border-gray-200 rounded bg-gray-50 text-xs"
          >
            <div className="px-3 py-2 font-semibold text-gray-700 border-b border-gray-200 flex items-center justify-between">
              <span>Iteration {entry.iteration}</span>
              <span className="text-gray-600 font-normal">
                {new Date(entry.timestamp).toLocaleTimeString()}
              </span>
            </div>

            <div className="divide-y divide-gray-200">
              <ExpandableSection
                label="Generation Prompt"
                isOpen={expandedSections[`${prefix}-gen`]}
                onToggle={() => toggleSection(`${prefix}-gen`)}
              >
                <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-gray-800 max-h-60 overflow-auto p-2">
                  {entry.generationPrompt}
                </pre>
              </ExpandableSection>

              <ExpandableSection
                label="Validation Prompt"
                isOpen={expandedSections[`${prefix}-val`]}
                onToggle={() => toggleSection(`${prefix}-val`)}
              >
                <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-gray-800 max-h-60 overflow-auto p-2">
                  {entry.validationPrompt}
                </pre>
              </ExpandableSection>

              <ExpandableSection
                label="Claude Raw Response"
                isOpen={expandedSections[`${prefix}-raw`]}
                onToggle={() => toggleSection(`${prefix}-raw`)}
              >
                <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-gray-800 max-h-60 overflow-auto p-2">
                  {entry.rawValidationResponse}
                </pre>
              </ExpandableSection>

              <ExpandableSection
                label={`Parsed Result — ${entry.validationResult.passed ? "PASS" : "FAIL"}`}
                isOpen={expandedSections[`${prefix}-parsed`]}
                onToggle={() => toggleSection(`${prefix}-parsed`)}
              >
                <div className="p-2 space-y-1">
                  <p>
                    <span className="font-medium">Passed:</span>{" "}
                    <span
                      className={
                        entry.validationResult.passed
                          ? "text-green-700"
                          : "text-red-700"
                      }
                    >
                      {entry.validationResult.passed ? "Yes" : "No"}
                    </span>
                  </p>
                  {entry.validationResult.labelsFound.length > 0 && (
                    <div>
                      <p className="font-medium">Labels:</p>
                      <ul className="ml-2">
                        {entry.validationResult.labelsFound.map((l, i) => (
                          <li key={i}>
                            {l.label}: {l.valueInDrawing} (expected {l.expected}){" "}
                            {l.correct ? (
                              <span className="text-green-600">&#10003;</span>
                            ) : (
                              <span className="text-red-600">&#10007;</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {entry.validationResult.issues.length > 0 && (
                    <div>
                      <p className="font-medium text-red-700">Issues:</p>
                      <ul className="ml-2 text-red-600">
                        {entry.validationResult.issues.map((issue, i) => (
                          <li key={i}>- {issue}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {entry.validationResult.missingDimensions.length > 0 && (
                    <div>
                      <p className="font-medium text-amber-700">Missing:</p>
                      <ul className="ml-2 text-amber-600">
                        {entry.validationResult.missingDimensions.map(
                          (d, i) => (
                            <li key={i}>- {d}</li>
                          )
                        )}
                      </ul>
                    </div>
                  )}
                </div>
              </ExpandableSection>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ExpandableSection({
  label,
  isOpen,
  onToggle,
  children,
}: {
  label: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <button
        onClick={onToggle}
        className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center justify-between text-gray-800"
      >
        <span>{label}</span>
        <span className="text-gray-600">{isOpen ? "▾" : "▸"}</span>
      </button>
      {isOpen && <div className="border-t border-gray-100">{children}</div>}
    </div>
  );
}
