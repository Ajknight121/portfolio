import { useRef } from "react";
import { FaEdit, FaImages, FaTrash } from "react-icons/fa";
import type { ArtPiece } from "../types/art";
import { formatArtDateRange, getDefaultVersion } from "../data/artworks";
import ArtMedia from "./ArtMedia";

export interface ArtProps {
  artContent: ArtPiece;
  isExpanded?: boolean;
  onSelect: (
    piece: ArtPiece,
    originRect: DOMRect,
    mediaFrameEl: HTMLElement,
    triggerEl: HTMLElement
  ) => void;
  onEdit?: (piece: ArtPiece) => void;
  onDelete?: (piece: ArtPiece) => void;
}

export default function Art({
  artContent,
  isExpanded = false,
  onSelect,
  onEdit,
  onDelete,
}: ArtProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mediaFrameRef = useRef<HTMLDivElement>(null);
  const defaultVersion = getDefaultVersion(artContent);
  const dateLabel = formatArtDateRange(artContent.startDate, artContent.endDate);
  const versionCount = artContent.versions.length;

  const handleOpen = () => {
    const mediaEl = mediaFrameRef.current;
    const triggerEl = triggerRef.current;
    if (!mediaEl || !triggerEl) return;
    onSelect(artContent, mediaEl.getBoundingClientRect(), mediaEl, triggerEl);
  };

  return (
    <article className={`art-card ${isExpanded ? "is-lifted" : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className="art-card-trigger"
        onClick={handleOpen}
        aria-label={`Inspect artwork ${artContent.title}${versionCount > 1 ? `, ${versionCount} versions` : ""}`}
      >
        <div ref={mediaFrameRef} className="art-card-media-frame">
          {defaultVersion ? (
            <ArtMedia
              version={defaultVersion}
              alt={`${artContent.title}${defaultVersion.label ? ` — ${defaultVersion.label}` : ""}`}
              mode="card"
            />
          ) : (
            <div className="art-card-empty-media">No media</div>
          )}

          {versionCount > 1 && (
            <span className="art-version-pill" title={`${versionCount} versions`}>
              <FaImages aria-hidden="true" />
              <span>{versionCount}</span>
            </span>
          )}
        </div>

        <div className="art-card-footer">
          <h3 className="art-card-title">{artContent.title}</h3>
          {dateLabel && <p className="art-card-date">{dateLabel}</p>}
        </div>
      </button>

      {import.meta.env.DEV && (onEdit || onDelete) && (
        <div className="art-card-dev-actions">
          {onEdit && (
            <button
              type="button"
              className="art-dev-icon-btn"
              title="Edit artwork (Dev)"
              aria-label={`Edit ${artContent.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onEdit(artContent);
              }}
            >
              <FaEdit />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              className="art-dev-icon-btn art-dev-icon-btn-danger"
              title="Delete artwork (Dev)"
              aria-label={`Delete ${artContent.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(artContent);
              }}
            >
              <FaTrash />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
