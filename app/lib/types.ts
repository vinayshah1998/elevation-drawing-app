/** All values in centimeters (cm). Decimals allowed. */
export interface Dimensions {
  width: number;
  height: number;
  depth: number;
  custom: Record<string, number>;
  subMeasurements: SubMeasurement[];
}

export interface SubMeasurement {
  name: string;
  value: number;
  views: ViewType[];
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

export type ViewType = "reference" | "front" | "side" | "back" | "top" | "joinery";

export const VIEW_SEQUENCE: ViewType[] = ["reference", "front", "side", "back", "top", "joinery"];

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

export interface StyleSpec {
  lineWeight: string;
  shadingStyle: string;
  labelAppearance: string;
  layoutConventions: string;
  spacing: string;
  rawDescription: string;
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
    | "awaiting_approval"
    | "approved"
    | "detecting_submeasurements";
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
  reference: "Reference View",
  front: "Front Elevation",
  side: "Side Elevation",
  back: "Back Elevation",
  top: "Top Elevation",
  joinery: "Joinery Diagram",
};

export interface IterateRequest {
  image: string;
  productName: string;
  dimensions: Dimensions;
  view: ViewType;
  previousImage: string;
  humanFeedback?: string;
}
