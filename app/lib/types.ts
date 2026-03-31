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
    | "cross_validation_passed";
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
