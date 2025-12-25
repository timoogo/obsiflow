import path from "path";

export function getCardIdFromPath(cardPath: string): string | null {
  if (!cardPath || typeof cardPath !== "string") {
    return null;
  }
  const baseName = path.basename(cardPath, path.extname(cardPath));
  return baseName || null;
}
