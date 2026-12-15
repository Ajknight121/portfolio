import { useState } from "react";
import { FaPlay, FaYoutube } from "react-icons/fa";
import type { ArtVersion } from "../types/art";
import { inferMediaType } from "../data/artworks";
import {
  extractYouTubeId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from "../utils/youtube";

interface ArtMediaProps {
  version: ArtVersion;
  alt: string;
  mode: "card" | "stage" | "thumb";
  className?: string;
}

export default function ArtMedia({ version, alt, mode, className = "" }: ArtMediaProps) {
  const [loaded, setLoaded] = useState(false);
  const mediaType = version.type || inferMediaType(version.src);
  const youtubeId = extractYouTubeId(version.src);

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

  return (
    <img
      src={version.src}
      alt={alt}
      loading={mode === "stage" ? "eager" : "lazy"}
      className={`art-media-${mode}-img ${loaded ? "is-loaded" : ""} ${className}`.trim()}
      onLoad={() => setLoaded(true)}
    />
  );
}
