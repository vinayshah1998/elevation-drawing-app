"use client";

import { useState } from "react";
import { ViewType } from "@/app/lib/types";

const VIEW_LABELS: Record<ViewType, string> = {
  front: "Front Elevation",
  side: "Side Elevation",
  back: "Back Elevation",
  top: "Top Elevation",
};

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

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 p-6">
        <h2 className="text-lg font-semibold mb-1">
          Feedback for {VIEW_LABELS[view]}
        </h2>
        <p className="text-sm text-gray-700 mb-4">
          Provide additional measurements, material details, or corrections.
          This will be used in the next generation.
        </p>

        <textarea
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
