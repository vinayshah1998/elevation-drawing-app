"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import ImageUpload from "./components/ImageUpload";
import DimensionForm from "./components/DimensionForm";
import ProgressTracker from "./components/ProgressTracker";
import ResultsDisplay from "./components/ResultsDisplay";
import HumanFeedbackModal from "./components/HumanFeedbackModal";
import InputSummary from "./components/InputSummary";
import ApprovalGate from "./components/ApprovalGate";
import {
  Dimensions,
  ViewType,
  ViewResult,
  ViewStatus,
  SSEEvent,
  DebugLogEntry,
  CrossValidationResult,
  StyleSpec,
  VIEW_SEQUENCE,
} from "./lib/types";

type AppState = "input" | "processing" | "awaiting_approval" | "results";

const DEFAULT_VIEW_STATUS: ViewStatus = {
  status: "generating",
  iteration: 0,
  maxIterations: 10,
};

export default function Home() {
  const [appState, setAppState] = useState<AppState>("input");

  // Input state
  const [productName, setProductName] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<Dimensions>({
    width: 0,
    height: 0,
    depth: 0,
    custom: {},
    subMeasurements: [],
  });
  const [maxIterations, setMaxIterations] = useState(10);

  // Sequential flow state
  const [currentViewIndex, setCurrentViewIndex] = useState(0);
  const [approvedViews, setApprovedViews] = useState<
    Partial<Record<ViewType, ViewResult>>
  >({});
  const [styleSpec, setStyleSpec] = useState<StyleSpec | null>(null);
  const [pendingResult, setPendingResult] = useState<ViewResult | null>(null);

  // Processing state
  const [viewStatuses, setViewStatuses] = useState<
    Partial<Record<ViewType, ViewStatus>>
  >({});

  // Debug logs
  const [debugLogs, setDebugLogs] = useState<
    Partial<Record<ViewType, DebugLogEntry[]>>
  >({});

  // Cross-validation state
  const [crossValidationStatus, setCrossValidationStatus] = useState<
    "idle" | "validating" | "passed" | "failed"
  >("idle");
  const [crossValidationResult, setCrossValidationResult] =
    useState<CrossValidationResult | null>(null);

  // Results state
  const [results, setResults] = useState<
    Partial<Record<ViewType, ViewResult | null>>
  >({});
  const [iteratingView, setIteratingView] = useState<ViewType | null>(null);
  const [feedbackView, setFeedbackView] = useState<ViewType | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Keep a base64 of the original image for iterate requests
  const imageBase64Ref = useRef<string>("");

  const handleImageSelect = useCallback((file: File) => {
    setImageFile(file);
    setImagePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      imageBase64Ref.current = result.split(",")[1] || "";
    };
    reader.readAsDataURL(file);
  }, []);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentView = VIEW_SEQUENCE[currentViewIndex] as ViewType | undefined;

  const processSSEStream = useCallback(
    async (
      response: Response,
      onComplete?: (view: ViewType, result: ViewResult) => void
    ) => {
      const reader = response.body?.getReader();
      if (!reader) return;

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event: SSEEvent = JSON.parse(line.slice(6));

            // Handle cross-validation events (no view)
            if (
              event.status === "cross_validating" ||
              event.status === "cross_validation_passed" ||
              event.status === "cross_validation_failed"
            ) {
              if (event.status === "cross_validating") {
                setCrossValidationStatus("validating");
              } else if (event.status === "cross_validation_passed") {
                setCrossValidationStatus("passed");
                if (event.crossValidation) {
                  setCrossValidationResult(event.crossValidation);
                }
              } else if (event.status === "cross_validation_failed") {
                setCrossValidationStatus("failed");
                if (event.crossValidation) {
                  setCrossValidationResult(event.crossValidation);
                }
              }
              continue;
            }

            if (!event.view) continue;

            // Handle debug log entries
            if (event.status === "debug_log" && event.debugEntry) {
              setDebugLogs((prev) => ({
                ...prev,
                [event.view!]: [...(prev[event.view!] || []), event.debugEntry!],
              }));
              continue;
            }

            setViewStatuses((prev) => ({
              ...prev,
              [event.view!]: {
                status: event.status,
                iteration: event.iteration || prev[event.view!]?.iteration || 0,
                maxIterations:
                  event.maxIterations || prev[event.view!]?.maxIterations || 10,
                issues: event.issues,
              },
            }));

            if (
              event.status === "complete" &&
              event.image &&
              event.validation
            ) {
              const viewResult: ViewResult = {
                view: event.view,
                imageBase64: event.image,
                validation: event.validation,
                iterations: event.iterations || 0,
              };
              setResults((prev) => ({
                ...prev,
                [event.view!]: viewResult,
              }));
              onComplete?.(event.view, viewResult);
            }
          } catch {
            // Skip malformed events
          }
        }
      }
    },
    []
  );

  const generateSingleView = async (
    view: ViewType,
    feedback?: string
  ) => {
    if (!imageFile || !productName) return;

    setViewStatuses((prev) => ({
      ...prev,
      [view]: { ...DEFAULT_VIEW_STATUS, maxIterations },
    }));
    setDebugLogs((prev) => ({ ...prev, [view]: [] }));

    const formData = new FormData();
    formData.append("image", imageFile);
    formData.append("productName", productName);
    formData.append("dimensions", JSON.stringify(dimensions));
    formData.append("view", view);
    formData.append("maxIterations", String(maxIterations));

    if (styleSpec) {
      formData.append("styleSpec", JSON.stringify(styleSpec));
    }

    // Pass approved views for cross-reference context
    const approvedData: Record<string, ViewResult> = {};
    for (const [k, v] of Object.entries(approvedViews)) {
      if (v) approvedData[k] = v;
    }
    if (Object.keys(approvedData).length > 0) {
      formData.append("approvedViews", JSON.stringify(approvedData));
    }

    try {
      const response = await fetch("/api/generate-single", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || `Server error (${response.status})`);
      }

      let completedResult: ViewResult | null = null;
      await processSSEStream(response, (_view, result) => {
        completedResult = result;
      });

      if (completedResult) {
        setPendingResult(completedResult);
        setAppState("awaiting_approval");
      }
    } catch (err) {
      console.error("Generation failed:", err);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Generation failed. Please try again."
      );
    }
  };

  const handleGenerate = async () => {
    if (!imageFile || !productName) return;

    setAppState("processing");
    setErrorMessage(null);
    setCurrentViewIndex(0);
    setApprovedViews({});
    setStyleSpec(null);
    setPendingResult(null);
    setResults({});
    setDebugLogs({});
    setCrossValidationStatus("idle");
    setCrossValidationResult(null);

    // Start with the first view in the sequence
    await generateSingleView(VIEW_SEQUENCE[0]);
  };

  const handleApprove = async () => {
    if (!pendingResult || !currentView) return;

    // Store approved view
    const newApproved = { ...approvedViews, [currentView]: pendingResult };
    setApprovedViews(newApproved);
    setResults((prev) => ({ ...prev, [currentView]: pendingResult }));
    setPendingResult(null);

    // If reference view was just approved, extract style spec
    if (currentView === "reference") {
      setAppState("processing");
      setViewStatuses((prev) => ({
        ...prev,
        [currentView]: {
          status: "approved" as SSEEvent["status"],
          iteration: pendingResult.iterations,
          maxIterations,
        },
      }));

      try {
        const { extractStyleSpec } = await import("./lib/style-extractor");
        const spec = await extractStyleSpec(pendingResult.imageBase64);
        setStyleSpec(spec);
      } catch {
        // Style extraction is non-critical, continue without it
      }
    }

    // Move to next view
    const nextIndex = currentViewIndex + 1;
    if (nextIndex < VIEW_SEQUENCE.length) {
      setCurrentViewIndex(nextIndex);
      setAppState("processing");
      await generateSingleView(VIEW_SEQUENCE[nextIndex]);
    } else {
      // All views approved
      setAppState("results");
    }
  };

  const handleReject = async (feedback?: string) => {
    if (!currentView) return;

    setPendingResult(null);
    setAppState("processing");

    // Regenerate the current view
    await generateSingleView(currentView, feedback);
  };

  const handleIterate = async (view: ViewType) => {
    setIteratingView(view);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/iterate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: imageBase64Ref.current,
          productName,
          dimensions,
          view,
          previousImage: results[view]?.imageBase64 || "",
        }),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || `Server error (${response.status})`);
      }

      await processSSEStream(response);
    } catch (err) {
      console.error("Iteration failed:", err);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Iteration failed. Please try again."
      );
    }

    setIteratingView(null);
  };

  const handleFeedbackSubmit = async (feedback: string) => {
    if (!feedbackView) return;
    const view = feedbackView;
    setFeedbackView(null);
    setIteratingView(view);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/iterate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: imageBase64Ref.current,
          productName,
          dimensions,
          view,
          previousImage: results[view]?.imageBase64 || "",
          humanFeedback: feedback,
        }),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || `Server error (${response.status})`);
      }

      await processSSEStream(response);
    } catch (err) {
      console.error("Feedback iteration failed:", err);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Feedback iteration failed. Please try again."
      );
    }

    setIteratingView(null);
  };

  const handleStartOver = () => {
    setAppState("input");
    setResults({});
    setDebugLogs({});
    setCrossValidationStatus("idle");
    setCrossValidationResult(null);
    setCurrentViewIndex(0);
    setApprovedViews({});
    setStyleSpec(null);
    setPendingResult(null);
  };

  const isFormValid =
    imageFile &&
    productName.trim() &&
    dimensions.width &&
    dimensions.height &&
    dimensions.depth;

  return (
    <div className="min-h-full bg-gray-50">
      <header className="bg-white border-b px-6 py-4">
        <h1 className="text-xl font-bold text-gray-900">
          Elevation Drawing Generator
        </h1>
        <p className="text-sm text-gray-700">
          Generate production-quality AI elevation drawings with sequential
          approval
        </p>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {appState === "input" && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="bg-white rounded-lg border p-6 space-y-5">
              <div>
                <label
                  htmlFor="product-name"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Product Name
                </label>
                <input
                  id="product-name"
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="e.g. Modern Armchair, Standing Desk, Bookshelf"
                  className="w-full border rounded px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Product Image
                </label>
                <ImageUpload
                  onImageSelect={handleImageSelect}
                  preview={imagePreview}
                />
              </div>

              <DimensionForm
                dimensions={dimensions}
                onChange={setDimensions}
                imageBase64={imageBase64Ref.current || undefined}
                productName={productName || undefined}
              />

              <div>
                <label
                  htmlFor="max-iterations"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Max Iterations per View
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="max-iterations"
                    type="range"
                    min={1}
                    max={20}
                    value={maxIterations}
                    onChange={(e) =>
                      setMaxIterations(parseInt(e.target.value))
                    }
                    className="flex-1"
                  />
                  <span className="text-sm font-mono w-8 text-center">
                    {maxIterations}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={handleGenerate}
              disabled={!isFormValid}
              className="w-full py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
            >
              Generate Elevation Drawings
            </button>
          </div>
        )}

        {appState === "processing" && (
          <div className="space-y-6">
            <InputSummary
              productName={productName}
              imagePreview={imagePreview}
              dimensions={dimensions}
            />
            <div className="text-center">
              <h2 className="text-lg font-semibold mb-1">
                Generating: {currentView ? currentView.charAt(0).toUpperCase() + currentView.slice(1) : ""} View
              </h2>
              <p className="text-sm text-gray-700">
                Step {currentViewIndex + 1} of {VIEW_SEQUENCE.length} — Each
                view is generated and validated before you review it
              </p>
            </div>
            <ProgressTracker
              viewStatuses={viewStatuses}
              debugLogs={debugLogs}
              crossValidationStatus={crossValidationStatus}
              crossValidationResult={crossValidationResult}
              currentView={currentView}
            />
          </div>
        )}

        {appState === "awaiting_approval" && pendingResult && currentView && (
          <div className="space-y-6">
            <InputSummary
              productName={productName}
              imagePreview={imagePreview}
              dimensions={dimensions}
            />
            <div className="text-center">
              <h2 className="text-lg font-semibold mb-1">
                Review & Approve
              </h2>
              <p className="text-sm text-gray-700">
                Step {currentViewIndex + 1} of {VIEW_SEQUENCE.length} —
                Approve this view to continue to the next
              </p>
            </div>
            {errorMessage && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex items-start gap-3">
                <span className="text-red-600 text-lg leading-none">
                  &#10007;
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-red-800">
                    Something went wrong
                  </p>
                  <p className="text-sm text-red-700 mt-0.5">
                    {errorMessage}
                  </p>
                </div>
                <button
                  onClick={() => setErrorMessage(null)}
                  className="text-red-400 hover:text-red-600 text-sm"
                  aria-label="Dismiss error"
                >
                  &#10005;
                </button>
              </div>
            )}
            <ApprovalGate
              currentView={currentView}
              result={pendingResult}
              approvedViews={approvedViews}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          </div>
        )}

        {appState === "results" && (
          <div className="space-y-6">
            <InputSummary
              productName={productName}
              imagePreview={imagePreview}
              dimensions={dimensions}
            />
            {errorMessage && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex items-start gap-3">
                <span className="text-red-600 text-lg leading-none">
                  &#10007;
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-red-800">
                    Something went wrong
                  </p>
                  <p className="text-sm text-red-700 mt-0.5">
                    {errorMessage}
                  </p>
                </div>
                <button
                  onClick={() => setErrorMessage(null)}
                  className="text-red-400 hover:text-red-600 text-sm"
                  aria-label="Dismiss error"
                >
                  &#10005;
                </button>
              </div>
            )}
            <ResultsDisplay
              results={results}
              onIterate={handleIterate}
              onFeedback={(view) => setFeedbackView(view)}
              iteratingView={iteratingView}
              debugLogs={debugLogs}
              dimensions={dimensions}
            />
            <div className="text-center">
              <button
                onClick={handleStartOver}
                className="px-6 py-2 text-sm border rounded hover:bg-gray-50"
              >
                Start Over
              </button>
            </div>
          </div>
        )}
      </main>

      {feedbackView && (
        <HumanFeedbackModal
          view={feedbackView}
          onSubmit={handleFeedbackSubmit}
          onClose={() => setFeedbackView(null)}
        />
      )}
    </div>
  );
}
