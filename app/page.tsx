"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import ImageUpload from "./components/ImageUpload";
import DimensionForm from "./components/DimensionForm";
import ProgressTracker from "./components/ProgressTracker";
import ResultsDisplay from "./components/ResultsDisplay";
import HumanFeedbackModal from "./components/HumanFeedbackModal";
import InputSummary from "./components/InputSummary";
import ComponentEditor from "./components/ComponentEditor";
import SVGPreview from "./components/SVGPreview";
import {
  Dimensions,
  ViewType,
  ViewResult,
  ViewStatus,
  SSEEvent,
  DebugLogEntry,
  CrossValidationResult,
  FurnitureComponent,
  FurnitureAnalysis,
  ExportResult,
} from "./lib/types";

type AppState = "input" | "analyzing" | "editing_components" | "processing" | "results" | "svg_results";
type GenerationMode = "ai" | "svg";

const DEFAULT_VIEW_STATUS: ViewStatus = {
  status: "generating",
  iteration: 0,
  maxIterations: 10,
};

const EMPTY_DEBUG_LOGS: Record<ViewType, DebugLogEntry[]> = {
  front: [],
  side: [],
  back: [],
  top: [],
};

export default function Home() {
  const [appState, setAppState] = useState<AppState>("input");
  const [generationMode, setGenerationMode] = useState<GenerationMode>("svg");

  // Input state
  const [productName, setProductName] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<Dimensions>({
    width: 0,
    height: 0,
    depth: 0,
    custom: {},
  });
  const [maxIterations, setMaxIterations] = useState(10);

  // Component analysis state (SVG mode)
  const [components, setComponents] = useState<FurnitureComponent[]>([]);
  const [analysisConfidence, setAnalysisConfidence] = useState(0);
  const [productType, setProductType] = useState("");
  const [svgResults, setSvgResults] = useState<Record<string, ExportResult>>({});

  // Processing state
  const [viewStatuses, setViewStatuses] = useState<
    Record<ViewType, ViewStatus>
  >({
    front: { ...DEFAULT_VIEW_STATUS },
    side: { ...DEFAULT_VIEW_STATUS },
    back: { ...DEFAULT_VIEW_STATUS },
    top: { ...DEFAULT_VIEW_STATUS },
  });

  // Debug logs
  const [debugLogs, setDebugLogs] = useState<Record<ViewType, DebugLogEntry[]>>(
    { ...EMPTY_DEBUG_LOGS }
  );

  // Two-pass phase tracking
  const [twoPassPhase, setTwoPassPhase] = useState<
    "idle" | "pass1" | "analyzing" | "reconciling" | "pass2"
  >("idle");

  // Cross-validation state
  const [crossValidationStatus, setCrossValidationStatus] = useState<
    "idle" | "validating" | "passed" | "failed"
  >("idle");
  const [crossValidationResult, setCrossValidationResult] =
    useState<CrossValidationResult | null>(null);

  // Results state
  const [results, setResults] = useState<
    Record<ViewType, ViewResult | null>
  >({
    front: null,
    side: null,
    back: null,
    top: null,
  });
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

    // Also store base64 for iterate endpoint
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Strip the data URL prefix to get raw base64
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

            // Handle global events (no view required)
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

            // Handle two-pass global events
            if (event.status === "reconciling") {
              setTwoPassPhase("reconciling");
              continue;
            }
            if (event.status === "reconciled") {
              setTwoPassPhase("pass2");
              if (event.components) {
                setComponents(event.components);
              }
              continue;
            }

            // Per-view events require event.view
            if (!event.view) continue;

            // Handle two-pass per-view events
            if (event.status === "pass1_complete") {
              setTwoPassPhase("analyzing");
              continue;
            }
            if (event.status === "analyzing_view") {
              setTwoPassPhase("analyzing");
              continue;
            }

            // Handle debug log entries
            if (event.status === "debug_log" && event.debugEntry) {
              setDebugLogs((prev) => ({
                ...prev,
                [event.view!]: [...prev[event.view!], event.debugEntry!],
              }));
              continue;
            }

            setViewStatuses((prev) => ({
              ...prev,
              [event.view!]: {
                status: event.status,
                iteration: event.iteration || prev[event.view!].iteration,
                maxIterations:
                  event.maxIterations || prev[event.view!].maxIterations,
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

  const handleGenerate = async () => {
    if (!imageFile || !productName) return;

    setAppState("processing");
    setErrorMessage(null);
    setViewStatuses({
      front: { ...DEFAULT_VIEW_STATUS, maxIterations },
      side: { ...DEFAULT_VIEW_STATUS, maxIterations },
      back: { ...DEFAULT_VIEW_STATUS, maxIterations },
      top: { ...DEFAULT_VIEW_STATUS, maxIterations },
    });
    setResults({ front: null, side: null, back: null, top: null });
    setDebugLogs({ front: [], side: [], back: [], top: [] });
    setCrossValidationStatus("idle");
    setCrossValidationResult(null);
    setTwoPassPhase(components.length > 0 ? "idle" : "pass1");

    const formData = new FormData();
    formData.append("image", imageFile);
    formData.append("productName", productName);
    formData.append("dimensions", JSON.stringify(dimensions));
    formData.append("maxIterations", String(maxIterations));
    if (components.length > 0) {
      formData.append("components", JSON.stringify(components));
    }

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || `Server error (${response.status})`);
      }

      await processSSEStream(response);

      // Stream ended, show results
      setAppState("results");
    } catch (err) {
      console.error("Generation failed:", err);
      setErrorMessage(
        err instanceof Error ? err.message : "Generation failed. Please try again."
      );
      setAppState("results");
    }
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
          ...(components.length > 0 && { components }),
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
        err instanceof Error ? err.message : "Iteration failed. Please try again."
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
          ...(components.length > 0 && { components }),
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
        err instanceof Error ? err.message : "Feedback iteration failed. Please try again."
      );
    }

    setIteratingView(null);
  };

  const handleStartOver = () => {
    setAppState("input");
    setResults({ front: null, side: null, back: null, top: null });
    setDebugLogs({ front: [], side: [], back: [], top: [] });
    setCrossValidationStatus("idle");
    setCrossValidationResult(null);
    setTwoPassPhase("idle");
    setComponents([]);
    setSvgResults({});
  };

  const handleAnalyze = async () => {
    if (!imageFile || !productName) return;

    setAppState("analyzing");
    setErrorMessage(null);

    const formData = new FormData();
    formData.append("image", imageFile);
    formData.append("productName", productName);
    formData.append("dimensions", JSON.stringify(dimensions));

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(text || `Server error (${response.status})`);
      }

      const analysis: FurnitureAnalysis = await response.json();
      setComponents(analysis.components);
      setAnalysisConfidence(analysis.confidence);
      setProductType(analysis.productType);
      setAppState("editing_components");
    } catch (err) {
      console.error("Analysis failed:", err);
      setErrorMessage(
        err instanceof Error ? err.message : "Analysis failed. Please try again."
      );
      setAppState("input");
    }
  };

  const handleGenerateSVG = async () => {
    setErrorMessage(null);

    try {
      const response = await fetch("/api/generate-svg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productName,
          dimensions,
          components,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const data = await response.json();
      setSvgResults(data.results);
      setAppState("svg_results");
    } catch (err) {
      console.error("SVG generation failed:", err);
      setErrorMessage(
        err instanceof Error ? err.message : "SVG generation failed. Please try again."
      );
    }
  };

  const isFormValid =
    imageFile && productName.trim() && dimensions.width && dimensions.height && dimensions.depth;

  return (
    <div className="min-h-full bg-gray-50">
      <header className="bg-white border-b px-6 py-4">
        <h1 className="text-xl font-bold text-gray-900">
          Elevation Drawing Generator
        </h1>
        <p className="text-sm text-gray-700">
          Generate AI elevation drawings validated for dimensional accuracy
        </p>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {appState === "input" && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="bg-white rounded-lg border p-6 space-y-5">
              <div>
                <label htmlFor="product-name" className="block text-sm font-medium text-gray-700 mb-1">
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
              />

              {/* Generation mode toggle */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Generation Mode
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setGenerationMode("svg")}
                    className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${
                      generationMode === "svg"
                        ? "bg-blue-50 border-blue-300 text-blue-700 font-medium"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <span className="block font-medium">Technical SVG/DXF</span>
                    <span className="block text-xs mt-0.5 opacity-75">
                      Precise sub-measurements, CAD-compatible
                    </span>
                  </button>
                  <button
                    onClick={() => setGenerationMode("ai")}
                    className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${
                      generationMode === "ai"
                        ? "bg-blue-50 border-blue-300 text-blue-700 font-medium"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <span className="block font-medium">AI-Generated</span>
                    <span className="block text-xs mt-0.5 opacity-75">
                      Realistic drawings with overall dimensions
                    </span>
                  </button>
                </div>
              </div>

              {generationMode === "ai" && (
                <div>
                  <label htmlFor="max-iterations" className="block text-sm font-medium text-gray-700 mb-1">
                    Max Iterations per View
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      id="max-iterations"
                      type="range"
                      min={1}
                      max={20}
                      value={maxIterations}
                      onChange={(e) => setMaxIterations(parseInt(e.target.value))}
                      className="flex-1"
                    />
                    <span className="text-sm font-mono w-8 text-center">
                      {maxIterations}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {generationMode === "svg" ? (
              <button
                onClick={handleAnalyze}
                disabled={!isFormValid}
                className="w-full py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                Analyze Components & Generate SVG
              </button>
            ) : (
              <button
                onClick={handleGenerate}
                disabled={!isFormValid}
                className="w-full py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                Generate Elevation Drawings
              </button>
            )}
          </div>
        )}

        {appState === "analyzing" && (
          <div className="max-w-2xl mx-auto space-y-6">
            <InputSummary
              productName={productName}
              imagePreview={imagePreview}
              dimensions={dimensions}
            />
            <div className="text-center py-12">
              <div className="inline-block w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
              <h2 className="text-lg font-semibold mb-1">Analyzing Product</h2>
              <p className="text-sm text-gray-700">
                Identifying furniture components and proportions...
              </p>
            </div>
          </div>
        )}

        {appState === "editing_components" && (
          <div className="max-w-2xl mx-auto space-y-6">
            <InputSummary
              productName={productName}
              imagePreview={imagePreview}
              dimensions={dimensions}
            />
            {errorMessage && (
              <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex items-start gap-3">
                <span className="text-red-600 text-lg leading-none">&#10007;</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-red-800">Something went wrong</p>
                  <p className="text-sm text-red-700 mt-0.5">{errorMessage}</p>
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
            <div className="bg-white rounded-lg border p-6">
              <ComponentEditor
                components={components}
                dimensions={dimensions}
                onChange={setComponents}
                confidence={analysisConfidence}
                productType={productType}
              />
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setAppState("input")}
                className="px-6 py-3 text-sm border rounded-lg hover:bg-gray-50"
              >
                Back
              </button>
              <button
                onClick={handleGenerateSVG}
                disabled={components.length === 0}
                className="flex-1 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                Generate SVG/DXF Drawings
              </button>
              <button
                onClick={handleGenerate}
                disabled={!imageFile || components.length === 0}
                className="flex-1 py-3 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
              >
                Generate AI Drawings
              </button>
            </div>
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
                Generating Drawings
              </h2>
              {twoPassPhase !== "idle" && (
                <div className="flex justify-center gap-2 mb-2">
                  {(["pass1", "analyzing", "reconciling", "pass2"] as const).map((phase) => {
                    const labels = {
                      pass1: "Base drawings",
                      analyzing: "Analyzing sub-measurements",
                      reconciling: "Reconciling measurements",
                      pass2: "Final drawings with sub-measurements",
                    };
                    const phaseOrder = ["pass1", "analyzing", "reconciling", "pass2"];
                    const currentIdx = phaseOrder.indexOf(twoPassPhase);
                    const thisIdx = phaseOrder.indexOf(phase);
                    const isDone = thisIdx < currentIdx;
                    const isActive = phase === twoPassPhase;
                    return (
                      <span
                        key={phase}
                        className={`text-xs px-2 py-1 rounded-full ${
                          isActive
                            ? "bg-blue-100 text-blue-700 font-medium"
                            : isDone
                            ? "bg-green-100 text-green-700"
                            : "bg-gray-100 text-gray-500"
                        }`}
                      >
                        {isDone ? "\u2713 " : ""}{labels[phase]}
                      </span>
                    );
                  })}
                </div>
              )}
              <p className="text-sm text-gray-700">
                {twoPassPhase === "pass1" && "Pass 1: Generating base elevation drawings..."}
                {twoPassPhase === "analyzing" && "Analyzing each view for sub-measurements..."}
                {twoPassPhase === "reconciling" && "Reconciling measurements across views for consistency..."}
                {twoPassPhase === "pass2" && "Pass 2: Regenerating with sub-measurement labels..."}
                {twoPassPhase === "idle" && "Each view is being generated and validated in parallel"}
              </p>
            </div>
            <ProgressTracker
              viewStatuses={viewStatuses}
              debugLogs={debugLogs}
              crossValidationStatus={crossValidationStatus}
              crossValidationResult={crossValidationResult}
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
                <span className="text-red-600 text-lg leading-none">&#10007;</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-red-800">Something went wrong</p>
                  <p className="text-sm text-red-700 mt-0.5">{errorMessage}</p>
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

        {appState === "svg_results" && (
          <div className="space-y-6">
            <InputSummary
              productName={productName}
              imagePreview={imagePreview}
              dimensions={dimensions}
            />
            <SVGPreview results={svgResults} />
            <div className="flex justify-center gap-3">
              <button
                onClick={() => setAppState("editing_components")}
                className="px-6 py-2 text-sm border rounded hover:bg-gray-50"
              >
                Edit Components
              </button>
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
