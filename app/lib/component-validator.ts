import { FurnitureComponent, Dimensions } from "./types";

export interface ValidationIssue {
  componentId: string;
  message: string;
  severity: "error" | "warning";
}

export function validateComponents(
  components: FurnitureComponent[],
  dimensions: Dimensions
): { valid: boolean; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];

  for (const comp of components) {
    // Proportion range check
    if (comp.startProportion < 0 || comp.startProportion > 1) {
      issues.push({
        componentId: comp.id,
        message: `${comp.label}: startProportion (${comp.startProportion}) must be between 0 and 1`,
        severity: "error",
      });
    }
    if (comp.endProportion < 0 || comp.endProportion > 1) {
      issues.push({
        componentId: comp.id,
        message: `${comp.label}: endProportion (${comp.endProportion}) must be between 0 and 1`,
        severity: "error",
      });
    }
    if (comp.endProportion <= comp.startProportion) {
      issues.push({
        componentId: comp.id,
        message: `${comp.label}: endProportion must be greater than startProportion`,
        severity: "error",
      });
    }

    // Physical reasonableness
    if (comp.valueCm <= 0) {
      issues.push({
        componentId: comp.id,
        message: `${comp.label}: value (${comp.valueCm}cm) must be positive`,
        severity: "error",
      });
    }

    // Check computed value matches proportions
    const overallDim =
      comp.measurementType === "height" ? dimensions.height :
      comp.measurementType === "width" ? dimensions.width :
      dimensions.depth;

    const expectedValue =
      Math.round((comp.endProportion - comp.startProportion) * overallDim * 10) / 10;

    if (Math.abs(comp.valueCm - expectedValue) > 0.2) {
      issues.push({
        componentId: comp.id,
        message: `${comp.label}: valueCm (${comp.valueCm}) doesn't match proportions (expected ${expectedValue}cm)`,
        severity: "warning",
      });
    }

    // View consistency: measurement type should match view
    for (const view of comp.visibleInViews) {
      if (comp.measurementType === "height" && view === "top") {
        issues.push({
          componentId: comp.id,
          message: `${comp.label}: height measurements are not visible in top view`,
          severity: "warning",
        });
      }
      if (comp.measurementType === "width" && view === "side") {
        issues.push({
          componentId: comp.id,
          message: `${comp.label}: width measurements are not directly visible in side view`,
          severity: "warning",
        });
      }
      if (comp.measurementType === "depth" && (view === "front" || view === "back")) {
        issues.push({
          componentId: comp.id,
          message: `${comp.label}: depth measurements are not visible in front/back view`,
          severity: "warning",
        });
      }
    }
  }

  // Check for suspicious overlaps on same axis
  const byType = groupBy(components, (c) => c.measurementType);
  for (const [type, comps] of Object.entries(byType)) {
    const sorted = [...comps].sort((a, b) => a.startProportion - b.startProportion);
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      // If two components on the same axis overlap significantly, warn
      if (a.endProportion > b.startProportion + 0.01) {
        // This might be intentional (e.g., "seat height" includes "leg height")
        // so we only warn, don't error
        issues.push({
          componentId: b.id,
          message: `${b.label} overlaps with ${a.label} on the ${type} axis (this may be intentional if one includes the other)`,
          severity: "warning",
        });
      }
    }
  }

  const hasErrors = issues.some((i) => i.severity === "error");
  return { valid: !hasErrors, issues };
}

function groupBy<T>(items: T[], key: (item: T) => string): Record<string, T[]> {
  const result: Record<string, T[]> = {};
  for (const item of items) {
    const k = key(item);
    if (!result[k]) result[k] = [];
    result[k].push(item);
  }
  return result;
}
