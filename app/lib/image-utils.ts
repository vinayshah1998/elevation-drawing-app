type ImageMediaType = "image/png" | "image/jpeg" | "image/gif" | "image/webp";

/**
 * Detect image media type from the first bytes of a base64-encoded image.
 * Falls back to "image/png" if the format is unrecognized.
 */
export function detectMediaType(base64Data: string): ImageMediaType {
  // Decode just enough bytes to check magic numbers
  const header = Buffer.from(base64Data.slice(0, 24), "base64");

  // JPEG: starts with FF D8 FF
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: starts with 89 50 4E 47
  if (
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47
  ) {
    return "image/png";
  }

  // GIF: starts with 47 49 46
  if (header[0] === 0x47 && header[1] === 0x49 && header[2] === 0x46) {
    return "image/gif";
  }

  // WebP: starts with 52 49 46 46 ... 57 45 42 50
  if (
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50
  ) {
    return "image/webp";
  }

  return "image/png";
}
