import { useEffect, useRef, useState } from "react";
import { FaPlay, FaYoutube } from "react-icons/fa";
import type { ArtVersion } from "../types/art";
import { inferMediaType } from "../data/artworks";
import {
  extractYouTubeId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from "../utils/youtube";

export type StageImageSizeMode = "original" | "fit";

interface ArtMediaProps {
  version: ArtVersion;
  alt: string;
  mode: "card" | "stage" | "thumb";
  className?: string;
  imageSizeMode?: StageImageSizeMode;
  onImageClick?: () => void;
}

export default function ArtMedia({
  version,
  alt,
  mode,
  className = "",
  imageSizeMode = "original",
  onImageClick,
}: ArtMediaProps) {
  const [loaded, setLoaded] = useState(false);
  const [isPixelArt, setIsPixelArt] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const mediaType = version.type || inferMediaType(version.src);
  const youtubeId = extractYouTubeId(version.src);

  const inspectImageDimensions = (img: HTMLImageElement) => {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setLoaded(true);
      setIsPixelArt(img.naturalWidth <= 256 && img.naturalHeight <= 256);
    }
  };

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete) {
      inspectImageDimensions(img);
    }
  }, [version.src]);

  if (mediaType === "youtube" || youtubeId) {
    if (mode === "stage" && youtubeId) {
      return (
        <iframe
          key={youtubeId}
          className={`art-media-stage-youtube ${className}`.trim()}
          src={getYouTubeEmbedUrl(youtubeId)}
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
          className={`art-video-badge art-video-badge-${mode} art-youtube-badge`}
          aria-hidden="true"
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
          key={version.src}
          className={`art-media-stage-video ${className}`.trim()}
          src={version.src}
          poster={version.poster}
          controls
          playsInline
          preload="metadata"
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
            className={`art-media-${mode}-video`}
          />
        )}
        <span className={`art-video-badge art-video-badge-${mode}`} aria-hidden="true">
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
