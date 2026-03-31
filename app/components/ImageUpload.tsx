"use client";

import { useCallback, useState } from "react";

interface ImageUploadProps {
  onImageSelect: (file: File) => void;
  preview: string | null;
}

export default function ImageUpload({
  onImageSelect,
  preview,
}: ImageUploadProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith("image/")) {
        onImageSelect(file);
      }
    },
    [onImageSelect]
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        onImageSelect(file);
      }
    },
    [onImageSelect]
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
        isDragging
          ? "border-blue-500 bg-blue-50"
          : "border-gray-300 hover:border-gray-400"
      }`}
      onClick={() => document.getElementById("file-input")?.click()}
    >
      <input
        id="file-input"
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />
      {preview ? (
        <div className="space-y-3">
          <img
            src={preview}
            alt="Product preview"
            className="max-h-48 mx-auto rounded"
          />
          <p className="text-sm text-gray-500">Click or drag to replace</p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="text-4xl text-gray-400">+</div>
          <p className="text-gray-600 font-medium">
            Drop product image here or click to browse
          </p>
          <p className="text-sm text-gray-400">PNG, JPG, WebP</p>
        </div>
      )}
    </div>
  );
}
