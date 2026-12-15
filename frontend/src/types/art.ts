export type ArtMediaType = "image" | "video";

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
  versions: ArtVersion[];
}
