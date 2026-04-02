"use client";

import { Dimensions } from "@/app/lib/types";

interface InputSummaryProps {
  productName: string;
  imagePreview: string | null;
  dimensions: Dimensions;
}

export default function InputSummary({
  productName,
  imagePreview,
  dimensions,
}: InputSummaryProps) {
  const customEntries = Object.entries(dimensions.custom);
  const subMeasurements = dimensions.subMeasurements || [];

  return (
    <div className="bg-gray-100 rounded-lg px-4 py-3 flex items-center gap-4">
      {imagePreview && (
        <img
          src={imagePreview}
          alt="Product"
          className="max-h-20 rounded border border-gray-200 object-contain"
        />
      )}
      <div className="min-w-0">
        <p className="font-semibold text-gray-800 text-sm truncate">
          {productName}
        </p>
        <p className="text-xs text-gray-700 mt-0.5">
          {dimensions.width} &times; {dimensions.height} &times;{" "}
          {dimensions.depth} cm
        </p>
        {customEntries.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {customEntries.map(([key, value]) => (
              <span
                key={key}
                className="inline-block bg-gray-200 text-gray-800 text-[11px] px-1.5 py-0.5 rounded"
              >
                {key}: {value}cm
              </span>
            ))}
          </div>
        )}
        {subMeasurements.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1">
            {subMeasurements.map((sm) => (
              <span
                key={sm.name}
                className="inline-block bg-purple-100 text-purple-800 text-[11px] px-1.5 py-0.5 rounded"
              >
                {sm.name}: {sm.value}cm
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
