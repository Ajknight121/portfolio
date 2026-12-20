import { useEffect, useRef, useState } from "react";
import {
  FaChevronLeft,
  FaChevronRight,
  FaEdit,
  FaEye,
  FaEyeSlash,
  FaTrash,
  FaYoutube,
} from "react-icons/fa";
import type { CodeProject } from "../types/project";
import {
  getDefaultProjectMediaIndex,
  inferProjectMediaType,
} from "../data/projects";
import {
  extractYouTubeId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from "../utils/youtube";
import Github from "./Github";
import OrderNumberInput from "./OrderNumberInput";

export interface ProjectProps {
  project: CodeProject;
  position?: number;
  totalCount?: number;
  canMovePrev?: boolean;
  canMoveNext?: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onEdit?: (project: CodeProject) => void;
  onDelete?: (project: CodeProject) => void;
  onMovePrev?: (project: CodeProject) => void;
  onMoveNext?: (project: CodeProject) => void;
  onMoveToPosition?: (project: CodeProject, nextPosition: number) => void;
  onTogglePrivate?: (project: CodeProject) => void;
  onDragStart?: (project: CodeProject) => void;
  onDragOver?: (project: CodeProject, e: React.DragEvent<HTMLElement>) => void;
  onDrop?: (project: CodeProject, e: React.DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
}

const URL_SPLIT_REGEX = /(https?:\/\/[^\s]+)/g;
const AUTO_ADVANCE_MS = 4500;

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
            className="project-inline-link"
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

export default function Project({
  project,
  position,
  totalCount,
  canMovePrev = false,
  canMoveNext = false,
  isDragging = false,
  isDragOver = false,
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
}: ProjectProps) {
  const media = project.media;
  const defaultIndex = getDefaultProjectMediaIndex(project);
  const [activeIndex, setActiveIndex] = useState<number>(defaultIndex);
  const [youtubePlaying, setYoutubePlaying] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [isPausedByUser, setIsPausedByUser] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [isPageVisible, setIsPageVisible] = useState(
    () => typeof document === "undefined" || !document.hidden
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  const mediaFrameRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setActiveIndex(defaultIndex);
    setYoutubePlaying(false);
    setVideoPlaying(false);
  }, [media.length, defaultIndex]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    setPrefersReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => setIsPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useEffect(() => {
    const el = mediaFrameRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        setIsInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const safeIndex =
    media.length > 0 ? Math.max(0, Math.min(activeIndex, media.length - 1)) : 0;
  const activeSlide = media[safeIndex];
  const hasMultipleSlides = media.length > 1;
  const activeType = activeSlide
    ? activeSlide.type || inferProjectMediaType(activeSlide.src)
    : "image";
  const isPrivate = Boolean(project.isPrivate);

  const goPrev = () => {
    if (!hasMultipleSlides) return;
    setYoutubePlaying(false);
    setVideoPlaying(false);
    setActiveIndex((prev) => (prev - 1 + media.length) % media.length);
  };

  const goNext = () => {
    if (!hasMultipleSlides) return;
    setYoutubePlaying(false);
    setVideoPlaying(false);
    setActiveIndex((prev) => (prev + 1) % media.length);
  };

  // Automatically transition slides unless hovered/focused, playing media, off-screen, or reduced motion
  useEffect(() => {
    if (
      !hasMultipleSlides ||
      isPausedByUser ||
      youtubePlaying ||
      videoPlaying ||
      !isInView ||
      !isPageVisible ||
      prefersReducedMotion
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % media.length);
    }, AUTO_ADVANCE_MS);

    return () => window.clearTimeout(timer);
  }, [
    activeIndex,
    hasMultipleSlides,
    isInView,
    isPageVisible,
    isPausedByUser,
    media.length,
    prefersReducedMotion,
    videoPlaying,
    youtubePlaying,
  ]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!hasMultipleSlides || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!hasMultipleSlides || !touchStartRef.current || e.changedTouches.length !== 1) {
      return;
    }
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const paragraphs = project.shortDescription
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const hasDevControls =
    import.meta.env.DEV &&
    Boolean(onEdit || onDelete || onMovePrev || onMoveNext || onTogglePrivate);

  return (
    <article
      className={[
        "project",
        import.meta.env.DEV && isPrivate ? "is-private" : "",
        isDragging ? "is-dragging-card" : "",
        isDragOver ? "is-drag-over-card" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      draggable={import.meta.env.DEV && Boolean(onDragStart)}
      onDragStart={
        import.meta.env.DEV && onDragStart
          ? (e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest("video, input, textarea, button, a, iframe")) {
                e.preventDefault();
                return;
              }
              onDragStart(project);
            }
          : undefined
      }
      onDragOver={
        import.meta.env.DEV && onDragOver
          ? (e) => onDragOver(project, e)
          : undefined
      }
      onDrop={
        import.meta.env.DEV && onDrop ? (e) => onDrop(project, e) : undefined
      }
      onDragEnd={import.meta.env.DEV ? onDragEnd : undefined}
    >
      <div
        ref={mediaFrameRef}
        className={[
          "project-media-frame",
          hasMultipleSlides ? "has-slideshow" : "",
          activeType === "video" ? "has-video-slide" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        tabIndex={hasMultipleSlides ? 0 : undefined}
        onMouseEnter={() => {
          if (hasMultipleSlides) setIsPausedByUser(true);
        }}
        onMouseLeave={() => {
          if (hasMultipleSlides) setIsPausedByUser(false);
        }}
        onFocus={() => {
          if (hasMultipleSlides) setIsPausedByUser(true);
        }}
        onBlur={(e) => {
          if (
            hasMultipleSlides &&
            !e.currentTarget.contains(e.relatedTarget as Node | null)
          ) {
            setIsPausedByUser(false);
          }
        }}
        onKeyDown={(e) => {
          if (!hasMultipleSlides) return;
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            goPrev();
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            goNext();
          }
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {media.length > 0 ? (
          <div className="project-slide-track">
            {media.map((slide, idx) => {
              const isActive = idx === safeIndex;
              const slideType = slide.type || inferProjectMediaType(slide.src);
              const slideYtId = extractYouTubeId(slide.src);
              const slideKey = slide.id || `${slide.src}-${idx}`;

              return (
                <div
                  key={slideKey}
                  className={`project-slide-item ${isActive ? "is-active" : ""}`}
                  aria-hidden={!isActive}
                >
                  {slideType === "youtube" || slideYtId ? (
                    isActive && youtubePlaying && slideYtId ? (
                      <iframe
                        className="project-media-youtube"
                        src={getYouTubeEmbedUrl(slideYtId, true)}
                        title={slide.caption || project.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                      />
                    ) : (
                      <button
                        type="button"
                        className="project-youtube-preview"
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => setYoutubePlaying(true)}
                        aria-label={`Play YouTube video for ${project.title}`}
                      >
                        <img
                          className="project-media-img"
                          src={
                            slide.poster ||
                            (slideYtId ? getYouTubeThumbnailUrl(slideYtId) : "")
                          }
                          alt={slide.caption || project.title}
                          loading="lazy"
                        />
                        <span
                          className="project-youtube-play-badge"
                          aria-hidden="true"
                        >
                          <FaYoutube />
                        </span>
                      </button>
                    )
                  ) : slideType === "video" ? (
                    isActive ? (
                      <video
                        className="project-media-video"
                        src={slide.src}
                        poster={slide.poster}
                        controls
                        playsInline
                        preload="metadata"
                        onPlay={() => setVideoPlaying(true)}
                        onPause={() => setVideoPlaying(false)}
                        onEnded={() => setVideoPlaying(false)}
                      />
                    ) : null
                  ) : (
                    <img
                      className="project-media-img"
                      src={slide.src}
                      alt={slide.caption || project.title}
                      title={slide.caption}
                      loading={isActive ? "eager" : "lazy"}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="project-empty-media">No media</div>
        )}

        {hasMultipleSlides && (
          <>
            <button
              type="button"
              className="project-slide-arrow project-slide-arrow-prev"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label={`Previous image for ${project.title}`}
            >
              <FaChevronLeft aria-hidden="true" />
            </button>
            <button
              type="button"
              className="project-slide-arrow project-slide-arrow-next"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label={`Next image for ${project.title}`}
            >
              <FaChevronRight aria-hidden="true" />
            </button>

            <div
              className="project-slide-dots"
              role="tablist"
              aria-label={`${project.title} slideshow`}
            >
              {media.map((slide, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <button
                    key={slide.id || `${slide.src}-${idx}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Slide ${idx + 1} of ${media.length}`}
                    className={`project-slide-dot ${isActive ? "is-active" : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setYoutubePlaying(false);
                      setVideoPlaying(false);
                      setActiveIndex(idx);
                    }}
                  >
                    <span className="project-slide-dot-circle" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </>
        )}

        {import.meta.env.DEV && isPrivate && (
          <span
            className="project-private-pill"
            title="Private — hidden from public build"
          >
            <FaEyeSlash aria-hidden="true" />
            <span>Private</span>
          </span>
        )}

        {hasDevControls && (
          <div className="project-dev-actions">
            {onMoveToPosition &&
              position !== undefined &&
              totalCount !== undefined &&
              totalCount > 1 && (
                <OrderNumberInput
                  position={position}
                  max={totalCount}
                  ariaLabel={`Order position for ${project.title}`}
                  className="project-card-order-input"
                  onCommit={(nextPos) => onMoveToPosition(project, nextPos)}
                />
              )}
            {onMovePrev && (
              <button
                type="button"
                className="project-dev-icon-btn"
                title="Move earlier (Dev)"
                aria-label={`Move ${project.title} earlier`}
                disabled={!canMovePrev}
                onClick={(e) => {
                  e.stopPropagation();
                  onMovePrev(project);
                }}
              >
                <FaChevronLeft />
              </button>
            )}
            {onMoveNext && (
              <button
                type="button"
                className="project-dev-icon-btn"
                title="Move later (Dev)"
                aria-label={`Move ${project.title} later`}
                disabled={!canMoveNext}
                onClick={(e) => {
                  e.stopPropagation();
                  onMoveNext(project);
                }}
              >
                <FaChevronRight />
              </button>
            )}
            {onTogglePrivate && (
              <button
                type="button"
                className={`project-dev-icon-btn ${isPrivate ? "project-dev-icon-btn-private" : ""}`}
                title={
                  isPrivate
                    ? "Private — click to make public in builds (Dev)"
                    : "Public — click to mark private (Dev)"
                }
                aria-label={
                  isPrivate
                    ? `Make ${project.title} public`
                    : `Mark ${project.title} private`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePrivate(project);
                }}
              >
                {isPrivate ? <FaEyeSlash /> : <FaEye />}
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                className="project-dev-icon-btn"
                title="Edit project (Dev)"
                aria-label={`Edit ${project.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(project);
                }}
              >
                <FaEdit />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="project-dev-icon-btn project-dev-icon-btn-danger"
                title="Delete project (Dev)"
                aria-label={`Delete ${project.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(project);
                }}
              >
                <FaTrash />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="project-desc-section">
        <div className="project-header-row">
          {project.liveUrl ? (
            <a
              href={project.liveUrl}
              className="project-title"
              target="_blank"
              rel="noopener noreferrer"
            >
              <h4>{project.title}</h4>
            </a>
          ) : (
            <h4 className="project-title-plain">{project.title}</h4>
          )}
          {project.githubUrl && <Github link={project.githubUrl} />}
        </div>

        {(project.subtitle || project.date) && (
          <div className="project-meta-row">
            {project.subtitle && (
              <p className="project-subtitle">{project.subtitle}</p>
            )}
            {project.date && <span className="project-date">{project.date}</span>}
          </div>
        )}

        {paragraphs.length > 0 && (
          <div className="project-desc">
            {paragraphs.map((para, idx) => (
              <p key={idx}>{renderTextWithLinks(para)}</p>
            ))}
          </div>
        )}

        {project.techStack && project.techStack.length > 0 && (
          <div className="project-tech-list" aria-label="Technologies used">
            {project.techStack.map((tech) => (
              <span key={tech} className="project-tech-chip">
                {tech}
              </span>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
