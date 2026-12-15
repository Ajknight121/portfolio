export type ArtMediaType = "image" | "video" | "youtube";

export interface ArtVersion {
  id: string;
  src: string;
  type: ArtMediaType;
  label?: string;
  caption?: string;
  date?: string;
  poster?: string;
}

export interface ArtPiece {
  id: string;
  title: string;
  startDate?: string;
  endDate?: string;
  note: string;
  tags?: string[];
  defaultVersionIndex?: number;
  isPrivate?: boolean;
  versions: ArtVersion[];
}
