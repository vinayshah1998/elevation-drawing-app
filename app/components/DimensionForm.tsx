"use client";

import { Dimensions } from "@/app/lib/types";

interface DimensionFormProps {
  dimensions: Dimensions;
  onChange: (dimensions: Dimensions) => void;
}

export default function DimensionForm({
  dimensions,
  onChange,
}: DimensionFormProps) {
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

  return (
    <div className="space-y-4">
      <h3 className="font-semibold text-gray-700">Dimensions (cm)</h3>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label htmlFor="dim-width" className="block text-sm text-gray-700 mb-1">Width</label>
          <input
            id="dim-width"
            type="number"
            value={dimensions.width || ""}
            onChange={(e) => updateField("width", e.target.value)}
            placeholder="cm"
            step="0.1"
            className="w-full border rounded px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="dim-height" className="block text-sm text-gray-700 mb-1">Height</label>
          <input
            id="dim-height"
            type="number"
            value={dimensions.height || ""}
            onChange={(e) => updateField("height", e.target.value)}
            placeholder="cm"
            step="0.1"
            className="w-full border rounded px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="dim-depth" className="block text-sm text-gray-700 mb-1">Depth</label>
          <input
            id="dim-depth"
            type="number"
            value={dimensions.depth || ""}
            onChange={(e) => updateField("depth", e.target.value)}
            placeholder="cm"
            step="0.1"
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
    </div>
  );
}
