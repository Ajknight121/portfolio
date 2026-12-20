import rawProjects from "./projects.json";
import type {
  CodeProject,
  ProjectMediaItem,
  ProjectMediaType,
} from "../types/project";
import { isYouTubeUrl } from "../utils/youtube";

const VIDEO_EXTENSIONS = new Set([".mp4", ".webm", ".mov", ".m4v", ".ogg"]);

export function inferProjectMediaType(filenameOrUrl: string): ProjectMediaType {
  if (isYouTubeUrl(filenameOrUrl)) return "youtube";
  const clean = filenameOrUrl.split("?")[0].split("#")[0].toLowerCase();
  const dotIdx = clean.lastIndexOf(".");
  if (dotIdx === -1) return "image";
  const ext = clean.slice(dotIdx);
  return VIDEO_EXTENSIONS.has(ext) ? "video" : "image";
}

export function getDefaultProjectMediaIndex(project: CodeProject): number {
  if (!project.media.length) return 0;
  const idx = project.defaultMediaIndex ?? 0;
  if (idx < 0 || idx >= project.media.length) return 0;
  return idx;
}

export function getDefaultProjectMedia(
  project: CodeProject
): ProjectMediaItem | undefined {
  if (!project.media.length) return undefined;
  return project.media[getDefaultProjectMediaIndex(project)];
}

export const projects: CodeProject[] = (rawProjects as CodeProject[])
  .filter((project) => import.meta.env.DEV || !project.isPrivate)
  .map((project) => ({
    ...project,
    media: project.media.map((item) => ({
      ...item,
      type: isYouTubeUrl(item.src)
        ? "youtube"
        : item.type || inferProjectMediaType(item.src),
    })),
  }));
