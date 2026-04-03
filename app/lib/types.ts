/** All values in centimeters (cm). Decimals allowed. */
export interface Dimensions {
  width: number;
  height: number;
  depth: number;
  custom: Record<string, number>;
}

export interface ValidationLabel {
  label: string;
  valueInDrawing: string;
  expected: string;
  correct: boolean;
}

export interface ValidationResult {
  passed: boolean;
  labelsFound: ValidationLabel[];
  issues: string[];
  missingDimensions: string[];
}

export interface ViewResult {
  view: ViewType;
  imageBase64: string;
  validation: ValidationResult;
  iterations: number;
}

export type ViewType = "front" | "side" | "back" | "top";

export interface DebugLogEntry {
  iteration: number;
  timestamp: number;
  generationPrompt: string;
  validationPrompt: string;
  rawValidationResponse: string;
  validationResult: ValidationResult;
}

export interface CrossValidationResult {
  passed: boolean;
  overallIssues: string[];
  perViewCorrections: Partial<Record<ViewType, string[]>>;
}

export interface SSEEvent {
  view?: ViewType;
  status:
    | "generating"
    | "validating"
    | "issues_found"
    | "complete"
    | "error"
    | "debug_log"
    | "cross_validating"
    | "cross_validation_failed"
    | "cross_validation_passed"
    | "pass1_complete"
    | "analyzing_view"
    | "reconciling"
    | "reconciled";
  iteration?: number;
  maxIterations?: number;
  issues?: string[];
  image?: string;
  validation?: ValidationResult;
  iterations?: number;
  error?: string;
  debugEntry?: DebugLogEntry;
  crossValidation?: CrossValidationResult;
  outerIteration?: number;
  maxOuterIterations?: number;
  pass?: 1 | 2;
  components?: FurnitureComponent[];
}

export interface ViewStatus {
  status: SSEEvent["status"];
  iteration: number;
  maxIterations: number;
  issues?: string[];
}

export const VIEW_LABELS: Record<ViewType, string> = {
  front: "Front Elevation",
  side: "Side Elevation",
  back: "Back Elevation",
  top: "Top Elevation",
};

export interface IterateRequest {
  image: string;
  productName: string;
  dimensions: Dimensions;
  view: ViewType;
  previousImage: string;
  humanFeedback?: string;
}

// --- Sub-measurement / programmatic drawing types ---

/** A furniture component with its proportional position within the overall dimensions */
export interface FurnitureComponent {
  id: string;
  name: string;
  label: string;
  measurementType: "height" | "width" | "depth";
  /** Proportion relative to the corresponding overall dimension (0.0 to 1.0) */
  startProportion: number;
  endProportion: number;
  /** Computed absolute value in cm */
  valueCm: number;
  visibleInViews: ViewType[];
}

export interface FurnitureAnalysis {
  productType: string;
  components: FurnitureComponent[];
  confidence: number;
}

/** A single dimension annotation line for SVG/DXF rendering */
export interface DimensionAnnotation {
  label: string;
  valueCm: number;
  /** Start and end points in normalized drawing coordinates (0-1) */
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  side: "left" | "right" | "top" | "bottom";
  isOverall: boolean;
}

export interface ElevationDrawingData {
  view: ViewType;
  productName: string;
  /** The overall dimension along the horizontal axis for this view (cm) */
  overallWidth: number;
  /** The overall dimension along the vertical axis for this view (cm) */
  overallHeight: number;
  annotations: DimensionAnnotation[];
  /** Optional AI-generated outline image to embed in SVG */
  outlineImageBase64?: string;
}

export interface ExportResult {
  svg: string;
  dxf: string;
}
