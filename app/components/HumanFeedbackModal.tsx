"use client";

import { useState, useEffect, useRef } from "react";
import { ViewType, VIEW_LABELS } from "@/app/lib/types";

interface HumanFeedbackModalProps {
  view: ViewType;
  onSubmit: (feedback: string) => void;
  onClose: () => void;
}

export default function HumanFeedbackModal({
  view,
  onSubmit,
  onClose,
}: HumanFeedbackModalProps) {
  const [feedback, setFeedback] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, textarea, [tabindex]:not([tabindex="-1"])'
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <div ref={dialogRef} className="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 p-6">
        <h2 id="feedback-modal-title" className="text-lg font-semibold mb-1">
          Feedback for {VIEW_LABELS[view]}
        </h2>
        <p className="text-sm text-gray-700 mb-4">
          Provide additional measurements, material details, or corrections.
          This will be used in the next generation.
        </p>

        <textarea
          ref={textareaRef}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder={`e.g.\n- Material: solid oak with brass hardware\n- The legs should be tapered\n- Add dimension for seat height: 450mm\n- The back should be slightly curved`}
          rows={6}
          className="w-full border rounded px-3 py-2 text-sm mb-4 resize-none"
        />

        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm border rounded hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={() => onSubmit(feedback)}
            disabled={!feedback.trim()}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            Regenerate with Feedback
          </button>
        </div>
      </div>
    </div>
  );
}
