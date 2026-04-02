"use client";

import { useState } from "react";
import { Dimensions, SubMeasurement, ViewType } from "@/app/lib/types";

interface DimensionFormProps {
  dimensions: Dimensions;
  onChange: (dimensions: Dimensions) => void;
  imageBase64?: string;
  productName?: string;
}

const SUB_VIEW_OPTIONS: { value: ViewType; label: string }[] = [
  { value: "front", label: "Front" },
  { value: "side", label: "Side" },
  { value: "back", label: "Back" },
  { value: "top", label: "Top" },
];

export default function DimensionForm({
  dimensions,
  onChange,
  imageBase64,
  productName,
}: DimensionFormProps) {
  const [detecting, setDetecting] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);

  const updateField = (field: "width" | "height" | "depth", value: string) => {
    onChange({ ...dimensions, [field]: parseFloat(value) || 0 });
  };

  const addCustom = () => {
    const key = `Dimension ${Object.keys(dimensions.custom).length + 1}`;
    onChange({
      ...dimensions,
      custom: { ...dimensions.custom, [key]: 0 },
    });
  };

  const updateCustomKey = (oldKey: string, newKey: string) => {
    const newCustom = { ...dimensions.custom };
    const value = newCustom[oldKey];
    delete newCustom[oldKey];
    newCustom[newKey] = value;
    onChange({ ...dimensions, custom: newCustom });
  };

  const updateCustomValue = (key: string, value: string) => {
    onChange({
      ...dimensions,
      custom: { ...dimensions.custom, [key]: parseFloat(value) || 0 },
    });
  };

  const removeCustom = (key: string) => {
    const newCustom = { ...dimensions.custom };
    delete newCustom[key];
    onChange({ ...dimensions, custom: newCustom });
  };

  // Sub-measurement handlers
  const subMeasurements = dimensions.subMeasurements || [];

  const addSubMeasurement = () => {
    const newSub: SubMeasurement = {
      name: `Sub ${subMeasurements.length + 1}`,
      value: 0,
      views: ["front"],
    };
    onChange({
      ...dimensions,
      subMeasurements: [...subMeasurements, newSub],
    });
  };

  const updateSubMeasurement = (index: number, updated: SubMeasurement) => {
    const newSubs = [...subMeasurements];
    newSubs[index] = updated;
    onChange({ ...dimensions, subMeasurements: newSubs });
  };

  const removeSubMeasurement = (index: number) => {
    onChange({
      ...dimensions,
      subMeasurements: subMeasurements.filter((_, i) => i !== index),
    });
  };

  const toggleSubView = (index: number, view: ViewType) => {
    const sub = subMeasurements[index];
    const views = sub.views.includes(view)
      ? sub.views.filter((v) => v !== view)
      : [...sub.views, view];
    updateSubMeasurement(index, { ...sub, views });
  };

  const handleAutoDetect = async () => {
    if (!imageBase64 || !productName) return;
    setDetecting(true);
    setDetectError(null);

    try {
      const response = await fetch("/api/detect-submeasurements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: imageBase64,
          productName,
          dimensions,
        }),
      });

      if (!response.ok) {
        throw new Error("Detection failed");
      }

      const detected: SubMeasurement[] = await response.json();
      if (detected.length > 0) {
        onChange({
          ...dimensions,
          subMeasurements: [...subMeasurements, ...detected],
        });
      }
    } catch (err) {
      setDetectError(
        err instanceof Error ? err.message : "Failed to detect sub-measurements"
      );
    }

    setDetecting(false);
  };

  return (
    <div className="space-y-4">
      <h3 className="font-semibold text-gray-700">Dimensions (cm)</h3>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label htmlFor="dim-width" className="block text-sm text-gray-700 mb-1">
            Width
          </label>
          <input
            id="dim-width"
            type="number"
            value={dimensions.width || ""}
            onChange={(e) => updateField("width", e.target.value)}
            placeholder="cm"
            step="0.1"
            lang="en"
            className="w-full border rounded px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="dim-height" className="block text-sm text-gray-700 mb-1">
            Height
          </label>
          <input
            id="dim-height"
            type="number"
            value={dimensions.height || ""}
            onChange={(e) => updateField("height", e.target.value)}
            placeholder="cm"
            step="0.1"
            lang="en"
            className="w-full border rounded px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="dim-depth" className="block text-sm text-gray-700 mb-1">
            Depth
          </label>
          <input
            id="dim-depth"
            type="number"
            value={dimensions.depth || ""}
            onChange={(e) => updateField("depth", e.target.value)}
            placeholder="cm"
            step="0.1"
            lang="en"
            className="w-full border rounded px-3 py-2 text-sm"
          />
        </div>
      </div>

      {Object.entries(dimensions.custom).map(([key, value]) => (
        <div key={key} className="flex gap-2 items-end">
          <div className="flex-1">
            <label className="block text-sm text-gray-700 mb-1">Name</label>
            <input
              type="text"
              value={key}
              onChange={(e) => updateCustomKey(key, e.target.value)}
              className="w-full border rounded px-3 py-2 text-sm"
            />
          </div>
          <div className="flex-1">
            <label className="block text-sm text-gray-700 mb-1">
              Value (cm)
            </label>
            <input
              type="number"
              value={value || ""}
              onChange={(e) => updateCustomValue(key, e.target.value)}
              step="0.1"
              lang="en"
              className="w-full border rounded px-3 py-2 text-sm"
            />
          </div>
          <button
            onClick={() => removeCustom(key)}
            className="px-3 py-2 text-red-500 hover:bg-red-50 rounded text-sm"
          >
            Remove
          </button>
        </div>
      ))}

      <button
        onClick={addCustom}
        className="text-sm text-blue-600 hover:text-blue-800"
      >
        + Add custom dimension
      </button>

      {/* Sub-measurements section */}
      <div className="border-t pt-4 mt-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-gray-700">
            Sub-Measurements (Production Details)
          </h3>
          {imageBase64 && productName && (
            <button
              onClick={handleAutoDetect}
              disabled={detecting}
              className="px-3 py-1.5 text-sm bg-purple-600 text-white rounded hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              {detecting ? "Detecting..." : "Auto-Detect"}
            </button>
          )}
        </div>

        {detectError && (
          <p className="text-sm text-red-600 mb-2">{detectError}</p>
        )}

        {subMeasurements.map((sub, i) => (
          <div key={i} className="border rounded p-3 mb-2 bg-gray-50 space-y-2">
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label className="block text-xs text-gray-700 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={sub.name}
                  onChange={(e) =>
                    updateSubMeasurement(i, { ...sub, name: e.target.value })
                  }
                  className="w-full border rounded px-2 py-1.5 text-sm"
                />
              </div>
              <div className="w-24">
                <label className="block text-xs text-gray-700 mb-1">
                  cm
                </label>
                <input
                  type="number"
                  value={sub.value || ""}
                  onChange={(e) =>
                    updateSubMeasurement(i, {
                      ...sub,
                      value: parseFloat(e.target.value) || 0,
                    })
                  }
                  step="0.1"
                  lang="en"
                  className="w-full border rounded px-2 py-1.5 text-sm"
                />
              </div>
              <button
                onClick={() => removeSubMeasurement(i)}
                className="px-2 py-1.5 text-red-500 hover:bg-red-50 rounded text-sm"
              >
                &#10005;
              </button>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-gray-700">Show in:</span>
              {SUB_VIEW_OPTIONS.map((opt) => (
                <label key={opt.value} className="inline-flex items-center gap-1 text-xs">
                  <input
                    type="checkbox"
                    checked={sub.views.includes(opt.value)}
                    onChange={() => toggleSubView(i, opt.value)}
                    className="rounded"
                  />
                  {opt.label}
                </label>
              ))}
            </div>
          </div>
        ))}

        <button
          onClick={addSubMeasurement}
          className="text-sm text-blue-600 hover:text-blue-800"
        >
          + Add sub-measurement
        </button>
      </div>
    </div>
  );
}
