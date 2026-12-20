export type ProjectMediaType = "image" | "video" | "youtube";

export interface ProjectMediaItem {
  id: string;
  src: string;
  type: ProjectMediaType;
  caption?: string;
  poster?: string;
}

export interface CodeProject {
  id: string;
  title: string;
  subtitle?: string;
  shortDescription: string;
  liveUrl?: string;
  githubUrl?: string;
  techStack?: string[];
  date?: string;
  isPrivate?: boolean;
  defaultMediaIndex?: number;
  media: ProjectMediaItem[];
}
