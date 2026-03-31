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

export type ViewType = "front" | "side" | "back";

export interface SSEEvent {
  view: ViewType;
  status: "generating" | "validating" | "issues_found" | "complete" | "error";
  iteration?: number;
  maxIterations?: number;
  issues?: string[];
  image?: string;
  validation?: ValidationResult;
  iterations?: number;
  error?: string;
}

export interface IterateRequest {
  image: string;
  productName: string;
  dimensions: Dimensions;
  view: ViewType;
  previousImage: string;
  humanFeedback?: string;
}
