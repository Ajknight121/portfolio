import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  FaCalendarAlt,
  FaChevronLeft,
  FaChevronRight,
  FaCompress,
  FaExpand,
  FaTag,
  FaTimes,
} from "react-icons/fa";
import type { ArtPiece } from "../types/art";
import {
  formatArtDateRange,
  getDefaultVersionIndex,
  inferMediaType,
} from "../data/artworks";
import ArtMedia, {
  getCachedImageDimensions,
  type StageImageSizeMode,
} from "./ArtMedia";

interface ArtDetailModalProps {
  piece: ArtPiece;
  originRect: DOMRect;
  originMediaEl: HTMLElement | null;
  triggerEl: HTMLElement | null;
  autoPlay?: boolean;
  onClose: () => void;
}

type ModalPhase = "entering" | "open" | "closing";

const URL_SPLIT_REGEX = /(https?:\/\/[^\s]+)/g;

function renderTextWithLinks(text: string) {
  const parts = text.split(URL_SPLIT_REGEX);
  return parts.map((part, idx) => {
    if (part.startsWith("http://") || part.startsWith("https://")) {
      const match = part.match(/^(.*?)([.,!?;:)]*)$/);
      const href = match?.[1] || part;
      const trailing = match?.[2] || "";
      return (
        <span key={idx}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="art-note-link"
          >
            {href}
          </a>
          {trailing}
        </span>
      );
    }
    return part;
  });
}

const SMALL_IMAGE_FIT_THRESHOLD_PX = 50;

function isSmallImage(width: number, height: number): boolean {
  return (
    width > 0 &&
    height > 0 &&
    (width < SMALL_IMAGE_FIT_THRESHOLD_PX ||
      height < SMALL_IMAGE_FIT_THRESHOLD_PX)
  );
}

export default function ArtDetailModal({
  piece,
  originRect,
  originMediaEl,
  triggerEl,
  autoPlay = false,
  onClose,
}: ArtDetailModalProps) {
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    getDefaultVersionIndex(piece)
  );
  const [shouldAutoPlay, setShouldAutoPlay] = useState<boolean>(autoPlay);
  const [phase, setPhase] = useState<ModalPhase>("entering");
  const [detectedDefaultModes, setDetectedDefaultModes] = useState<
    Record<string, StageImageSizeMode>
  >(() => {
    const initialVersion =
      piece.versions[getDefaultVersionIndex(piece)] ?? piece.versions[0];
    if (
      !initialVersion ||
      (initialVersion.type || inferMediaType(initialVersion.src)) !== "image"
    ) {
      return {};
    }
    const originImg = originMediaEl?.querySelector("img");
    if (
      originImg &&
      originImg.complete &&
      isSmallImage(originImg.naturalWidth, originImg.naturalHeight)
    ) {
      const initialKey = initialVersion.id || initialVersion.src;
      return { [initialKey]: "fit" };
    }
    return {};
  });
  const [userSizeOverrides, setUserSizeOverrides] = useState<
    Record<string, StageImageSizeMode>
  >({});

  const stageRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const isClosingRef = useRef(false);

  const versions = piece.versions;
  const activeVersion = versions[activeIndex] ?? versions[0];
  const activeVersionKey = activeVersion
    ? activeVersion.id || activeVersion.src
    : "";
  const hasMultipleVersions = versions.length > 1;
  const dateRange = formatArtDateRange(piece.startDate, piece.endDate);
  const isActiveImage = Boolean(
    activeVersion &&
      (activeVersion.type || inferMediaType(activeVersion.src)) === "image"
  );
  const cachedActiveDims =
    isActiveImage && activeVersion
      ? getCachedImageDimensions(activeVersion.src)
      : undefined;
  const defaultImageSizeMode: StageImageSizeMode =
    detectedDefaultModes[activeVersionKey] ??
    (cachedActiveDims
      ? isSmallImage(cachedActiveDims.width, cachedActiveDims.height)
        ? "fit"
        : "original"
      : "original");
  const imageSizeMode: StageImageSizeMode =
    userSizeOverrides[activeVersionKey] ?? defaultImageSizeMode;

  const handleStageImageDimensions = useCallback(
    ({ width, height }: { width: number; height: number }) => {
      if (!activeVersionKey) return;
      const nextDefault: StageImageSizeMode = isSmallImage(width, height)
        ? "fit"
        : "original";
      setDetectedDefaultModes((prev) =>
        prev[activeVersionKey] === nextDefault
          ? prev
          : { ...prev, [activeVersionKey]: nextDefault }
      );
    },
    [activeVersionKey]
  );

  const toggleImageSizeMode = useCallback(() => {
    if (!activeVersionKey) return;
    setUserSizeOverrides((prev) => {
      const current = prev[activeVersionKey] ?? defaultImageSizeMode;
      return {
        ...prev,
        [activeVersionKey]: current === "original" ? "fit" : "original",
      };
    });
  }, [activeVersionKey, defaultImageSizeMode]);

  // FLIP Enter Animation: measure modal stage, invert back to clicked card rect, then play to identity
  useLayoutEffect(() => {
    const stageEl = stageRef.current;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (!stageEl || prefersReducedMotion) {
      setPhase("open");
      return;
    }

    const targetRect = stageEl.getBoundingClientRect();
    if (targetRect.width === 0 || targetRect.height === 0) {
      setPhase("open");
      return;
    }

    const dx =
      originRect.left +
      originRect.width / 2 -
      (targetRect.left + targetRect.width / 2);
    const dy =
      originRect.top +
      originRect.height / 2 -
      (targetRect.top + targetRect.height / 2);
    const sx = originRect.width / targetRect.width;
    const sy = originRect.height / targetRect.height;

    // Invert immediately before paint
    stageEl.style.transition = "none";
    stageEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
    stageEl.style.borderRadius = "14px";

    // Force layout flush so the inverted start state commits
    stageEl.getBoundingClientRect();

    let rafId2 = 0;
    const rafId1 = requestAnimationFrame(() => {
      stageEl.style.transition =
        "transform 360ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 360ms cubic-bezier(0.22, 1, 0.36, 1)";
      stageEl.style.transform = "translate3d(0, 0, 0) scale(1, 1)";
      stageEl.style.borderRadius = "12px";

      rafId2 = requestAnimationFrame(() => {
        setPhase("open");
      });
    });

    return () => {
      cancelAnimationFrame(rafId1);
      cancelAnimationFrame(rafId2);
    };
  }, [originRect]);

  // Reverse FLIP Close Animation: shrink stage smoothly back into its gallery slot
  const handleRequestClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setPhase("closing");

    const finishClose = () => {
      onClose();
      triggerEl?.focus();
    };

    const stageEl = stageRef.current;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (!stageEl || prefersReducedMotion) {
      window.setTimeout(finishClose, 160);
      return;
    }

    const currentOriginRect =
      originMediaEl && document.body.contains(originMediaEl)
        ? originMediaEl.getBoundingClientRect()
        : originRect;

    // Reset any inline transform briefly to measure true resting rect
    stageEl.style.transition = "none";
    stageEl.style.transform = "translate3d(0, 0, 0) scale(1, 1)";
    const targetRect = stageEl.getBoundingClientRect();

    if (
      targetRect.width === 0 ||
      targetRect.height === 0 ||
      currentOriginRect.width === 0 ||
      currentOriginRect.height === 0
    ) {
      window.setTimeout(finishClose, 180);
      return;
    }

    const dx =
      currentOriginRect.left +
      currentOriginRect.width / 2 -
      (targetRect.left + targetRect.width / 2);
    const dy =
      currentOriginRect.top +
      currentOriginRect.height / 2 -
      (targetRect.top + targetRect.height / 2);
    const sx = currentOriginRect.width / targetRect.width;
    const sy = currentOriginRect.height / targetRect.height;

    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      stageEl.removeEventListener("transitionend", onEnd);
      finishClose();
    };

    const onEnd = (e: TransitionEvent) => {
      if (e.target === stageEl && e.propertyName === "transform") {
        done();
      }
    };

    stageEl.addEventListener("transitionend", onEnd);
    stageEl.style.transition =
      "transform 280ms cubic-bezier(0.4, 0, 0.2, 1), border-radius 280ms cubic-bezier(0.4, 0, 0.2, 1)";
    stageEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;
    stageEl.style.borderRadius = "14px";

    window.setTimeout(done, 340);
  }, [onClose, originMediaEl, originRect, triggerEl]);

  const goPrev = useCallback(() => {
    setShouldAutoPlay(false);
    setActiveIndex((prev) => (prev - 1 + versions.length) % versions.length);
  }, [versions.length]);

  const goNext = useCallback(() => {
    setShouldAutoPlay(false);
    setActiveIndex((prev) => (prev + 1) % versions.length);
  }, [versions.length]);

  // Lock page scroll & focus close button on open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Keyboard shortcuts (Escape, ArrowLeft, ArrowRight)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleRequestClose();
      } else if (hasMultipleVersions && e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (hasMultipleVersions && e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, handleRequestClose, hasMultipleVersions]);

  // Smoothly scroll the active thumbnail into view in the carousel
  useEffect(() => {
    const activeThumb = thumbRefs.current[activeIndex];
    activeThumb?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [activeIndex]);

  const modalContent = (
    <div
      className={`art-modal-overlay phase-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="art-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleRequestClose();
        }
      }}
    >
      <div className="art-modal-shell">
        <header className="art-modal-topbar">
          <div className="art-modal-counter">
            {hasMultipleVersions
              ? `Version ${activeIndex + 1} of ${versions.length}`
              : "1 Version"}
            {activeVersion?.label ? ` • ${activeVersion.label}` : ""}
          </div>
          <div className="art-modal-topbar-actions">
            {isActiveImage && (
              <button
                type="button"
                className="art-modal-size-btn"
                onClick={toggleImageSizeMode}
                title={
                  imageSizeMode === "original"
                    ? "Switch to Fit view"
                    : "Switch to Original size"
                }
                aria-label={
                  imageSizeMode === "original"
                    ? "Scale image to fit view"
                    : "Reset image to original size"
                }
              >
                {imageSizeMode === "original" ? (
                  <>
                    <FaExpand aria-hidden="true" />
                    <span>"Original"</span>
                  </>
                ) : (
                  <>
                    <FaCompress aria-hidden="true" />
                    <span>Fit</span>
                  </>
                )}
              </button>
            )}
            <button
              ref={closeBtnRef}
              type="button"
              className="art-modal-close-btn"
              onClick={handleRequestClose}
              aria-label="Close artwork details"
            >
              <FaTimes />
            </button>
          </div>
        </header>

        <div className="art-modal-body">
          {/* Left / Main column: Big current view + Version Carousel */}
          <div className="art-modal-viewer-col">
            <div className="art-modal-stage-wrap">
              <div ref={stageRef} className="art-modal-media-stage">
                {activeVersion && (
                  <ArtMedia
                    key={activeVersion.id || activeVersion.src}
                    version={activeVersion}
                    alt={`${piece.title}${activeVersion.label ? ` — ${activeVersion.label}` : ""}`}
                    mode="stage"
                    imageSizeMode={imageSizeMode}
                    autoPlay={shouldAutoPlay}
                    onImageClick={isActiveImage ? toggleImageSizeMode : undefined}
                    onImageDimensions={
                      isActiveImage ? handleStageImageDimensions : undefined
                    }
                  />
                )}
              </div>
            </div>

            {/* Version Carousel Strip with Left/Right Arrows */}
            <div className="art-carousel-wrap">
              {hasMultipleVersions && (
                <button
                  type="button"
                  className="art-carousel-nav art-carousel-nav-prev"
                  onClick={goPrev}
                  aria-label="Previous version"
                >
                  <FaChevronLeft />
                </button>
              )}

              <div
                className={`art-carousel-strip ${hasMultipleVersions ? "has-nav" : ""}`}
                role="tablist"
                aria-label="Artwork versions"
              >
                {versions.map((version, idx) => {
                  const isSelected = idx === activeIndex;
                  return (
                    <button
                      key={version.id || `${version.src}-${idx}`}
                      ref={(el) => {
                        thumbRefs.current[idx] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      className={`art-carousel-thumb ${isSelected ? "is-active" : ""}`}
                      onClick={() => {
                        setShouldAutoPlay(false);
                        setActiveIndex(idx);
                      }}
                    >
                      <div className="art-carousel-thumb-media">
                        <ArtMedia
                          version={version}
                          alt={version.label || `Version ${idx + 1}`}
                          mode="thumb"
                        />
                      </div>
                      <span className="art-carousel-thumb-label">
                        {version.label || `Version ${idx + 1}`}
                      </span>
                    </button>
                  );
                })}
              </div>

              {hasMultipleVersions && (
                <button
                  type="button"
                  className="art-carousel-nav art-carousel-nav-next"
                  onClick={goNext}
                  aria-label="Next version"
                >
                  <FaChevronRight />
                </button>
              )}
            </div>
          </div>

          {/* Right / Bottom column: Artwork Details & Notes */}
          <aside className="art-modal-details-col">
            <h2 id="art-modal-title" className="art-details-title">
              {piece.title}
            </h2>

            {dateRange && (
              <div className="art-details-meta-row">
                <FaCalendarAlt aria-hidden="true" />
                <span>{dateRange}</span>
              </div>
            )}

            {piece.tags && piece.tags.length > 0 && (
              <div className="art-details-tags">
                {piece.tags.map((tag) => (
                  <span key={tag} className="art-tag-chip">
                    <FaTag aria-hidden="true" />
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {(activeVersion?.label || activeVersion?.caption || activeVersion?.date) && (
              <div className="art-version-note-box">
                <div className="art-version-note-header">
                  <strong>{activeVersion.label || `Version ${activeIndex + 1}`}</strong>
                  {activeVersion.date && (
                    <span className="art-version-note-date">{activeVersion.date}</span>
                  )}
                </div>
                {activeVersion.caption && (
                  <p className="art-version-note-caption">
                    {renderTextWithLinks(activeVersion.caption)}
                  </p>
                )}
              </div>
            )}

            <div className="art-details-notes-section">
              <h3 className="art-details-notes-heading">Notes</h3>
              <div className="art-details-notes-body">
                <p className="art-details-notes-text">
                  {piece.note
                    ? renderTextWithLinks(piece.note)
                    : "No notes added for this artwork yet."}
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
