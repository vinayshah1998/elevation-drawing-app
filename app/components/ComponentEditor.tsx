"use client";

import { Dimensions, FurnitureComponent, ViewType } from "@/app/lib/types";

interface ComponentEditorProps {
  components: FurnitureComponent[];
  dimensions: Dimensions;
  onChange: (components: FurnitureComponent[]) => void;
  confidence: number;
  productType: string;
}

const VIEW_OPTIONS: { value: ViewType; label: string }[] = [
  { value: "front", label: "Front" },
  { value: "side", label: "Side" },
  { value: "back", label: "Back" },
  { value: "top", label: "Top" },
];

export default function ComponentEditor({
  components,
  dimensions,
  onChange,
  confidence,
  productType,
}: ComponentEditorProps) {
  const getOverallDim = (type: "height" | "width" | "depth") => {
    switch (type) {
      case "height": return dimensions.height;
      case "width": return dimensions.width;
      case "depth": return dimensions.depth;
    }
  };

  const updateComponent = (index: number, updates: Partial<FurnitureComponent>) => {
    const updated = [...components];
    const comp = { ...updated[index], ...updates };

    // Recompute valueCm if proportions changed
    if ("startProportion" in updates || "endProportion" in updates || "measurementType" in updates) {
      const overall = getOverallDim(comp.measurementType);
      comp.valueCm = Math.round((comp.endProportion - comp.startProportion) * overall * 10) / 10;
    }

    updated[index] = comp;
    onChange(updated);
  };

  const updateValueCm = (index: number, newValue: number) => {
    const comp = components[index];
    const overall = getOverallDim(comp.measurementType);
    if (overall <= 0) return;

    const span = newValue / overall;
    const updated = [...components];
    updated[index] = {
      ...comp,
      valueCm: newValue,
      endProportion: Math.min(1, comp.startProportion + span),
    };
    onChange(updated);
  };

  const addComponent = () => {
    const newComp: FurnitureComponent = {
      id: `custom_${Date.now()}`,
      name: "",
      label: "",
      measurementType: "height",
      startProportion: 0,
      endProportion: 0.5,
      valueCm: Math.round(dimensions.height * 0.5 * 10) / 10,
      visibleInViews: ["front", "side"],
    };
    onChange([...components, newComp]);
  };

  const removeComponent = (index: number) => {
    onChange(components.filter((_, i) => i !== index));
  };

  const toggleView = (index: number, view: ViewType) => {
    const comp = components[index];
    const views = comp.visibleInViews.includes(view)
      ? comp.visibleInViews.filter((v) => v !== view)
      : [...comp.visibleInViews, view];
    updateComponent(index, { visibleInViews: views });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-gray-700">Sub-Measurements</h3>
          <p className="text-xs text-gray-500">
            Detected product type: <span className="font-medium">{productType}</span>
            {" | "}
            Confidence: <span className="font-medium">{Math.round(confidence * 100)}%</span>
          </p>
        </div>
      </div>

      {/* Visual preview */}
      <div className="bg-white border rounded-lg p-4">
        <div className="flex gap-6">
          {/* Height preview (front view) */}
          <div className="flex-shrink-0">
            <p className="text-xs text-gray-500 mb-1 text-center">Front</p>
            <div className="relative w-20 bg-gray-100 border" style={{ height: 200 }}>
              {components
                .filter(
                  (c) =>
                    c.measurementType === "height" &&
                    c.visibleInViews.includes("front")
                )
                .map((comp, i) => {
                  const bottom = comp.startProportion * 100;
                  const height = (comp.endProportion - comp.startProportion) * 100;
                  const colors = [
                    "bg-blue-200 border-blue-400",
                    "bg-green-200 border-green-400",
                    "bg-amber-200 border-amber-400",
                    "bg-purple-200 border-purple-400",
                    "bg-pink-200 border-pink-400",
                  ];
                  return (
                    <div
                      key={comp.id}
                      className={`absolute left-0 right-0 border-y ${colors[i % colors.length]} opacity-60`}
                      style={{
                        bottom: `${bottom}%`,
                        height: `${height}%`,
                      }}
                      title={`${comp.label}: ${comp.valueCm}cm`}
                    />
                  );
                })}
            </div>
          </div>

          {/* Width preview (top view) */}
          <div className="flex-shrink-0">
            <p className="text-xs text-gray-500 mb-1 text-center">Top</p>
            <div className="relative bg-gray-100 border" style={{ width: 160, height: 100 }}>
              {components
                .filter(
                  (c) =>
                    c.measurementType === "width" &&
                    c.visibleInViews.includes("top")
                )
                .map((comp, i) => {
                  const left = comp.startProportion * 100;
                  const width = (comp.endProportion - comp.startProportion) * 100;
                  const colors = [
                    "bg-blue-200 border-blue-400",
                    "bg-green-200 border-green-400",
                    "bg-amber-200 border-amber-400",
                  ];
                  return (
                    <div
                      key={comp.id}
                      className={`absolute top-0 bottom-0 border-x ${colors[i % colors.length]} opacity-60`}
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                      }}
                      title={`${comp.label}: ${comp.valueCm}cm`}
                    />
                  );
                })}
            </div>
          </div>

          <div className="flex-1 text-xs text-gray-500 self-center">
            <p>Colored bands show where each sub-measurement falls proportionally.</p>
            <p className="mt-1">Adjust values below or add new measurements.</p>
          </div>
        </div>
      </div>

      {/* Component list */}
      {components.map((comp, index) => (
        <div key={comp.id} className="bg-white border rounded-lg p-4 space-y-3">
          <div className="flex gap-2 items-start">
            <div className="flex-1 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">Label</label>
                <input
                  type="text"
                  value={comp.label}
                  onChange={(e) => updateComponent(index, { label: e.target.value })}
                  className="w-full border rounded px-2 py-1.5 text-sm"
                  placeholder="e.g. Seat Height"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-0.5">Value (cm)</label>
                <input
                  type="number"
                  value={comp.valueCm || ""}
                  onChange={(e) => updateValueCm(index, parseFloat(e.target.value) || 0)}
                  step="0.1"
                  className="w-full border rounded px-2 py-1.5 text-sm"
                />
              </div>
            </div>
            <button
              onClick={() => removeComponent(index)}
              className="mt-4 px-2 py-1 text-red-500 hover:bg-red-50 rounded text-sm"
            >
              Remove
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs text-gray-500 mb-0.5">Type</label>
              <select
                value={comp.measurementType}
                onChange={(e) =>
                  updateComponent(index, {
                    measurementType: e.target.value as "height" | "width" | "depth",
                  })
                }
                className="w-full border rounded px-2 py-1.5 text-sm"
              >
                <option value="height">Height</option>
                <option value="width">Width</option>
                <option value="depth">Depth</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-0.5">Start (%)</label>
              <input
                type="number"
                value={Math.round(comp.startProportion * 100)}
                onChange={(e) =>
                  updateComponent(index, {
                    startProportion: Math.max(0, Math.min(100, parseInt(e.target.value) || 0)) / 100,
                  })
                }
                min={0}
                max={100}
                className="w-full border rounded px-2 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-0.5">End (%)</label>
              <input
                type="number"
                value={Math.round(comp.endProportion * 100)}
                onChange={(e) =>
                  updateComponent(index, {
                    endProportion: Math.max(0, Math.min(100, parseInt(e.target.value) || 0)) / 100,
                  })
                }
                min={0}
                max={100}
                className="w-full border rounded px-2 py-1.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-500 mb-1">Visible in views</label>
            <div className="flex gap-2">
              {VIEW_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => toggleView(index, opt.value)}
                  className={`px-2 py-0.5 text-xs rounded border ${
                    comp.visibleInViews.includes(opt.value)
                      ? "bg-blue-100 border-blue-300 text-blue-700"
                      : "bg-gray-50 border-gray-200 text-gray-400"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ))}

      <button
        onClick={addComponent}
        className="text-sm text-blue-600 hover:text-blue-800"
      >
        + Add sub-measurement
      </button>
    </div>
  );
}
