import { useRef } from "react";
import {
  FaChevronLeft,
  FaChevronRight,
  FaEdit,
  FaEye,
  FaEyeSlash,
  FaImages,
  FaTrash,
} from "react-icons/fa";
import type { ArtPiece } from "../types/art";
import { formatArtDateRange, getDefaultVersion } from "../data/artworks";
import ArtMedia from "./ArtMedia";
import OrderNumberInput from "./OrderNumberInput";

export interface ArtProps {
  artContent: ArtPiece;
  isExpanded?: boolean;
  position?: number;
  totalCount?: number;
  canMovePrev?: boolean;
  canMoveNext?: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onSelect: (
    piece: ArtPiece,
    originRect: DOMRect,
    mediaFrameEl: HTMLElement,
    triggerEl: HTMLElement,
    options?: { autoPlay?: boolean }
  ) => void;
  onEdit?: (piece: ArtPiece) => void;
  onDelete?: (piece: ArtPiece) => void;
  onMovePrev?: (piece: ArtPiece) => void;
  onMoveNext?: (piece: ArtPiece) => void;
  onMoveToPosition?: (piece: ArtPiece, nextPosition: number) => void;
  onTogglePrivate?: (piece: ArtPiece) => void;
  onDragStart?: (piece: ArtPiece) => void;
  onDragOver?: (piece: ArtPiece, e: React.DragEvent<HTMLElement>) => void;
  onDrop?: (piece: ArtPiece, e: React.DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
}

export default function Art({
  artContent,
  isExpanded = false,
  position,
  totalCount,
  canMovePrev = false,
  canMoveNext = false,
  isDragging = false,
  isDragOver = false,
  onSelect,
  onEdit,
  onDelete,
  onMovePrev,
  onMoveNext,
  onMoveToPosition,
  onTogglePrivate,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: ArtProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const mediaFrameRef = useRef<HTMLDivElement>(null);
  const defaultVersion = getDefaultVersion(artContent);
  const dateLabel = formatArtDateRange(artContent.startDate, artContent.endDate);
  const versionCount = artContent.versions.length;
  const isPrivate = Boolean(artContent.isPrivate);

  const handleOpen = (autoPlay = false) => {
    const mediaEl = mediaFrameRef.current;
    const triggerEl = triggerRef.current;
    if (!mediaEl || !triggerEl) return;
    onSelect(
      artContent,
      mediaEl.getBoundingClientRect(),
      mediaEl,
      triggerEl,
      autoPlay ? { autoPlay: true } : undefined
    );
  };

  const hasDevControls =
    import.meta.env.DEV &&
    Boolean(onEdit || onDelete || onMovePrev || onMoveNext || onTogglePrivate);

  return (
    <article
      className={[
        "art-card",
        isExpanded ? "is-lifted" : "",
        import.meta.env.DEV && isPrivate ? "is-private" : "",
        isDragging ? "is-dragging-card" : "",
        isDragOver ? "is-drag-over-card" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      draggable={import.meta.env.DEV && Boolean(onDragStart)}
      onDragStart={
        import.meta.env.DEV && onDragStart
          ? () => onDragStart(artContent)
          : undefined
      }
      onDragOver={
        import.meta.env.DEV && onDragOver
          ? (e) => onDragOver(artContent, e)
          : undefined
      }
      onDrop={
        import.meta.env.DEV && onDrop
          ? (e) => onDrop(artContent, e)
          : undefined
      }
      onDragEnd={import.meta.env.DEV ? onDragEnd : undefined}
    >
      <button
        ref={triggerRef}
        type="button"
        className="art-card-trigger"
        onClick={() => handleOpen(false)}
        aria-label={`Inspect artwork ${artContent.title}${versionCount > 1 ? `, ${versionCount} versions` : ""}`}
      >
        <div ref={mediaFrameRef} className="art-card-media-frame">
          {defaultVersion ? (
            <ArtMedia
              version={defaultVersion}
              alt={`${artContent.title}${defaultVersion.label ? ` — ${defaultVersion.label}` : ""}`}
              mode="card"
              onPlayBadgeClick={() => handleOpen(true)}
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

          {import.meta.env.DEV && isPrivate && (
            <span
              className="art-private-pill"
              title="Private — hidden from public build"
            >
              <FaEyeSlash aria-hidden="true" />
              <span>Private</span>
            </span>
          )}
        </div>

        <div className="art-card-footer">
          <h3 className="art-card-title">{artContent.title}</h3>
          {dateLabel && <p className="art-card-date">{dateLabel}</p>}
        </div>
      </button>

      {hasDevControls && (
        <div className="art-card-dev-actions">
          {onMoveToPosition && position !== undefined && totalCount !== undefined && totalCount > 1 && (
            <OrderNumberInput
              position={position}
              max={totalCount}
              ariaLabel={`Order position for ${artContent.title}`}
              className="art-card-order-input"
              onCommit={(nextPos) => onMoveToPosition(artContent, nextPos)}
            />
          )}
          {onMovePrev && (
            <button
              type="button"
              className="art-dev-icon-btn"
              title="Move earlier (Dev)"
              aria-label={`Move ${artContent.title} earlier`}
              disabled={!canMovePrev}
              onClick={(e) => {
                e.stopPropagation();
                onMovePrev(artContent);
              }}
            >
              <FaChevronLeft />
            </button>
          )}
          {onMoveNext && (
            <button
              type="button"
              className="art-dev-icon-btn"
              title="Move later (Dev)"
              aria-label={`Move ${artContent.title} later`}
              disabled={!canMoveNext}
              onClick={(e) => {
                e.stopPropagation();
                onMoveNext(artContent);
              }}
            >
              <FaChevronRight />
            </button>
          )}
          {onTogglePrivate && (
            <button
              type="button"
              className={`art-dev-icon-btn ${isPrivate ? "art-dev-icon-btn-private" : ""}`}
              title={
                isPrivate
                  ? "Private — click to make public in builds (Dev)"
                  : "Public — click to mark private (Dev)"
              }
              aria-label={
                isPrivate
                  ? `Make ${artContent.title} public`
                  : `Mark ${artContent.title} private`
              }
              onClick={(e) => {
                e.stopPropagation();
                onTogglePrivate(artContent);
              }}
            >
              {isPrivate ? <FaEyeSlash /> : <FaEye />}
            </button>
          )}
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
