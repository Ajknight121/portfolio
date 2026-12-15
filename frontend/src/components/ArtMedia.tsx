import { useState } from "react";
import { FaPlay } from "react-icons/fa";
import type { ArtVersion } from "../types/art";
import { inferMediaType } from "../data/artworks";

interface ArtMediaProps {
  version: ArtVersion;
  alt: string;
  mode: "card" | "stage" | "thumb";
  className?: string;
}

export default function ArtMedia({ version, alt, mode, className = "" }: ArtMediaProps) {
  const [loaded, setLoaded] = useState(false);
  const mediaType = version.type || inferMediaType(version.src);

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
