import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { FaPlay, FaYoutube } from "react-icons/fa";
import type { ArtVersion } from "../types/art";
import { inferMediaType } from "../data/artworks";
import {
  extractYouTubeId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from "../utils/youtube";

export type StageImageSizeMode = "original" | "fit";

export interface ImageDimensions {
  width: number;
  height: number;
}

const imageDimensionCache = new Map<string, ImageDimensions>();

export function getCachedImageDimensions(
  src: string
): ImageDimensions | undefined {
  return imageDimensionCache.get(src);
}

interface ArtMediaProps {
  version: ArtVersion;
  alt: string;
  mode: "card" | "stage" | "thumb";
  className?: string;
  imageSizeMode?: StageImageSizeMode;
  autoPlay?: boolean;
  onImageClick?: () => void;
  onPlayBadgeClick?: (e: React.MouseEvent<HTMLElement>) => void;
  onImageDimensions?: (dimensions: ImageDimensions) => void;
}

export default function ArtMedia({
  version,
  alt,
  mode,
  className = "",
  imageSizeMode = "original",
  autoPlay = false,
  onImageClick,
  onPlayBadgeClick,
  onImageDimensions,
}: ArtMediaProps) {
  const cachedDims = getCachedImageDimensions(version.src);
  const [loaded, setLoaded] = useState(() => Boolean(cachedDims));
  const [isPixelArt, setIsPixelArt] = useState(() =>
    cachedDims ? cachedDims.width <= 256 && cachedDims.height <= 256 : false
  );
  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaType = version.type || inferMediaType(version.src);
  const youtubeId = extractYouTubeId(version.src);

  const inspectImageDimensions = useCallback(
    (img: HTMLImageElement) => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        const dims: ImageDimensions = {
          width: img.naturalWidth,
          height: img.naturalHeight,
        };
        imageDimensionCache.set(version.src, dims);
        setLoaded(true);
        setIsPixelArt(dims.width <= 256 && dims.height <= 256);
        onImageDimensions?.(dims);
      }
    },
    [version.src, onImageDimensions]
  );

  useLayoutEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      inspectImageDimensions(img);
    }
  }, [version.src, inspectImageDimensions]);

  useEffect(() => {
    if (mode !== "stage" || mediaType !== "video" || !autoPlay) return;
    const video = videoRef.current;
    if (!video || !video.paused) return;

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        video.muted = true;
        void video.play().catch(() => {});
      });
    }
  }, [mode, mediaType, autoPlay, version.src]);

  const isPlayBadgeInteractive = mode === "card" && Boolean(onPlayBadgeClick);

  if (mediaType === "youtube" || youtubeId) {
    if (mode === "stage" && youtubeId) {
      return (
        <iframe
          key={youtubeId}
          className={`art-media-stage-youtube ${className}`.trim()}
          src={getYouTubeEmbedUrl(youtubeId, autoPlay)}
          title={alt}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      );
    }

    const thumbSrc =
      version.poster || (youtubeId ? getYouTubeThumbnailUrl(youtubeId) : "");

    return (
      <div className={`art-video-preview-wrap art-video-preview-${mode} ${className}`.trim()}>
        {thumbSrc ? (
          <img
            src={thumbSrc}
            alt={alt}
            loading="lazy"
            className={`art-media-${mode}-img`}
          />
        ) : (
          <div className="art-card-empty-media">YouTube</div>
        )}
        <span
          className={`art-video-badge art-video-badge-${mode} art-youtube-badge ${isPlayBadgeInteractive ? "is-interactive" : ""}`.trim()}
          aria-hidden={!isPlayBadgeInteractive}
          title={isPlayBadgeInteractive ? "Play video" : undefined}
          onClick={
            isPlayBadgeInteractive
              ? (e) => {
                  e.stopPropagation();
                  onPlayBadgeClick?.(e);
                }
              : undefined
          }
        >
          <FaYoutube />
        </span>
      </div>
    );
  }

  if (mediaType === "video") {
    if (mode === "stage") {
      return (
        <video
          ref={videoRef}
          key={version.src}
          className={`art-media-stage-video ${className}`.trim()}
          src={version.src}
          poster={version.poster}
          controls
          autoPlay={autoPlay}
          playsInline
          preload={autoPlay ? "auto" : "metadata"}
        >
          Your browser does not support video playback.
        </video>
      );
    }

    return (
      <div className={`art-video-preview-wrap art-video-preview-${mode} ${className}`.trim()}>
        {version.poster ? (
          <img
            src={version.poster}
            alt={alt}
            loading="lazy"
            className={`art-media-${mode}-img`}
          />
        ) : (
          <video
            src={`${version.src}#t=0.1`}
            muted
            playsInline
            preload="metadata"
            disablePictureInPicture
            disableRemotePlayback
            className={`art-media-${mode}-video`}
          />
        )}
        <span
          className={`art-video-badge art-video-badge-${mode} ${isPlayBadgeInteractive ? "is-interactive" : ""}`.trim()}
          aria-hidden={!isPlayBadgeInteractive}
          title={isPlayBadgeInteractive ? "Play video" : undefined}
          onClick={
            isPlayBadgeInteractive
              ? (e) => {
                  e.stopPropagation();
                  onPlayBadgeClick?.(e);
                }
              : undefined
          }
        >
          <FaPlay />
        </span>
      </div>
    );
  }

  const stageToggleClasses =
    mode === "stage"
      ? [
          imageSizeMode === "fit" ? "is-fit" : "is-original",
          onImageClick ? "is-toggleable" : "",
        ]
          .filter(Boolean)
          .join(" ")
      : "";

  return (
    <img
      ref={imgRef}
      src={version.src}
      alt={alt}
      loading={mode === "stage" ? "eager" : "lazy"}
      className={`art-media-${mode}-img ${loaded ? "is-loaded" : ""} ${isPixelArt ? "is-pixel-art" : ""} ${stageToggleClasses} ${className}`.trim()}
      title={
        mode === "stage" && onImageClick
          ? imageSizeMode === "fit"
            ? "Click for original size"
            : "Click to fit view"
          : undefined
      }
      onClick={mode === "stage" ? onImageClick : undefined}
      onLoad={(e) => inspectImageDimensions(e.currentTarget)}
    />
  );
}
