import rawArtworks from "./artworks.json";
import type { ArtMediaType, ArtPiece, ArtVersion } from "../types/art";
import { isYouTubeUrl } from "../utils/youtube";

const VIDEO_EXTENSIONS = new Set([".mp4", ".webm", ".mov", ".m4v", ".ogg"]);

export function inferMediaType(filenameOrUrl: string): ArtMediaType {
  if (isYouTubeUrl(filenameOrUrl)) return "youtube";
  const clean = filenameOrUrl.split("?")[0].split("#")[0].toLowerCase();
  const dotIdx = clean.lastIndexOf(".");
  if (dotIdx === -1) return "image";
  const ext = clean.slice(dotIdx);
  return VIDEO_EXTENSIONS.has(ext) ? "video" : "image";
}

export function getDefaultVersionIndex(piece: ArtPiece): number {
  if (!piece.versions.length) return 0;
  const idx = piece.defaultVersionIndex ?? 0;
  if (idx < 0 || idx >= piece.versions.length) return 0;
  return idx;
}

export function getDefaultVersion(piece: ArtPiece): ArtVersion | undefined {
  if (!piece.versions.length) return undefined;
  return piece.versions[getDefaultVersionIndex(piece)];
}

export function formatArtDateRange(startDate?: string, endDate?: string): string {
  if (startDate && endDate && startDate !== endDate) {
    return `${startDate} — ${endDate}`;
  }
  return startDate || endDate || "";
}

export const artworks: ArtPiece[] = (rawArtworks as ArtPiece[])
  .filter((piece) => import.meta.env.DEV || !piece.isPrivate)
  .map((piece) => ({
    ...piece,
    versions: piece.versions.map((v) => ({
      ...v,
      type: isYouTubeUrl(v.src) ? "youtube" : v.type || inferMediaType(v.src),
    })),
  }));
