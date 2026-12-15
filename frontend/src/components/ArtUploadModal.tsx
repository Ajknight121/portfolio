import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  FaArrowDown,
  FaArrowUp,
  FaPlay,
  FaStar,
  FaTimes,
  FaTrash,
  FaUpload,
} from "react-icons/fa";
import type { ArtMediaType, ArtPiece } from "../types/art";
import { getDefaultVersionIndex, inferMediaType } from "../data/artworks";
import { extractFileDates } from "../utils/fileDates";

interface ArtUploadModalProps {
  initialPiece?: ArtPiece | null;
  onClose: () => void;
  onSaved?: (piece: ArtPiece) => void;
}

interface DraftVersion {
  uid: string;
  id: string;
  file?: File;
  previewUrl: string;
  existingSrc?: string;
  type: ArtMediaType;
  label: string;
  caption: string;
  date: string;
  modifiedDate?: string;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function defaultLabelFromFilename(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, "");
  return stem.replace(/[-_]+/g, " ").trim() || "Version";
}

export default function ArtUploadModal({
  initialPiece,
  onClose,
  onSaved,
}: ArtUploadModalProps) {
  const isEditing = Boolean(initialPiece);

  const [title, setTitle] = useState(initialPiece?.title ?? "");
  const [slug, setSlug] = useState(initialPiece?.id ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initialPiece));
  const [startDate, setStartDate] = useState(initialPiece?.startDate ?? "");
  const [startDateTouched, setStartDateTouched] = useState(
    Boolean(initialPiece?.startDate)
  );
  const [endDate, setEndDate] = useState(initialPiece?.endDate ?? "");
  const [endDateTouched, setEndDateTouched] = useState(
    Boolean(initialPiece?.endDate)
  );
  const [tagsText, setTagsText] = useState(initialPiece?.tags?.join(", ") ?? "");
  const [note, setNote] = useState(initialPiece?.note ?? "");
  const [defaultIdx, setDefaultIdx] = useState<number>(
    initialPiece ? getDefaultVersionIndex(initialPiece) : 0
  );
  const [versions, setVersions] = useState<DraftVersion[]>(() =>
    (initialPiece?.versions ?? []).map((v, idx) => ({
      uid: `existing-${idx}-${v.id}`,
      id: v.id,
      existingSrc: v.src,
      previewUrl: v.src,
      type: v.type || inferMediaType(v.src),
      label: v.label ?? "",
      caption: v.caption ?? "",
      date: v.date ?? "",
    }))
  );

  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const createdUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const urls = createdUrlsRef.current;
    return () => {
      document.body.style.overflow = prevOverflow;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, saving]);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  };

  const addFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/")
    );
    if (!files.length) return;

    const extractedList = await Promise.all(
      files.map((file) => extractFileDates(file))
    );

    const added: DraftVersion[] = files.map((file, idx) => {
      const previewUrl = URL.createObjectURL(file);
      createdUrlsRef.current.push(previewUrl);
      const type: ArtMediaType = file.type.startsWith("video/")
        ? "video"
        : inferMediaType(file.name);
      const { earliestDate, modifiedDate } = extractedList[idx];
      return {
        uid: `file-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        id: `v-${Date.now()}-${idx + 1}`,
        file,
        previewUrl,
        type,
        label: defaultLabelFromFilename(file.name),
        caption: "",
        date: earliestDate || startDate || "",
        modifiedDate: modifiedDate || undefined,
      };
    });

    const isYmd = (d?: string): d is string =>
      Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d));

    const allVersions = [...versions, ...added];
    const startCandidates = allVersions
      .flatMap((v) => [v.date, v.modifiedDate])
      .filter(isYmd)
      .sort();
    const endCandidates = allVersions
      .flatMap((v) => [v.modifiedDate, v.date])
      .filter(isYmd)
      .sort();

    if (startCandidates.length > 0) {
      const earliest = startCandidates[0];
      const latest = endCandidates[endCandidates.length - 1];
      if (!startDateTouched) {
        setStartDate(earliest);
      }
      if (!endDateTouched && latest && latest > earliest) {
        setEndDate(latest);
      }
    }

    setVersions((prev) => [...prev, ...added]);
    setError(null);
  };

  const moveVersion = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= versions.length) return;
    setVersions((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    if (defaultIdx === idx) {
      setDefaultIdx(target);
    } else if (defaultIdx === target) {
      setDefaultIdx(idx);
    }
  };

  const removeVersion = (idx: number) => {
    setVersions((prev) => {
      const removed = prev[idx];
      if (removed?.file) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      const next = prev.filter((_, i) => i !== idx);
      if (defaultIdx >= next.length) {
        setDefaultIdx(Math.max(0, next.length - 1));
      } else if (idx < defaultIdx) {
        setDefaultIdx((d) => Math.max(0, d - 1));
      }
      return next;
    });
  };

  const updateVersionField = (
    idx: number,
    field: "label" | "caption" | "date",
    value: string
  ) => {
    setVersions((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Please enter a title for the artwork.");
      return;
    }
    if (versions.length === 0) {
      setError("Please add at least one image or video version.");
      return;
    }

    const finalSlug = slugify(slug || trimmedTitle) || `artwork-${Date.now()}`;
    setSaving(true);

    try {
      const uploadedVersions = [];
      for (let i = 0; i < versions.length; i++) {
        const v = versions[i];
        let finalSrc = v.existingSrc || "";
        let finalType = v.type;

        if (v.file) {
          const params = new URLSearchParams({
            slug: finalSlug,
            filename: v.file.name,
          });
          const res = await fetch(`/__dev-art/upload?${params.toString()}`, {
            method: "POST",
            body: v.file,
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || `Failed to upload ${v.file.name}`);
          }
          const uploaded = (await res.json()) as {
            src: string;
            type: ArtMediaType;
          };
          finalSrc = uploaded.src;
          finalType = uploaded.type;
        }

        uploadedVersions.push({
          id: v.id || `v-${i + 1}`,
          src: finalSrc,
          type: finalType,
          ...(v.label.trim() ? { label: v.label.trim() } : {}),
          ...(v.caption.trim() ? { caption: v.caption.trim() } : {}),
          ...(v.date.trim() ? { date: v.date.trim() } : {}),
        });
      }

      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const piecePayload: ArtPiece = {
        id: finalSlug,
        title: trimmedTitle,
        ...(startDate.trim() ? { startDate: startDate.trim() } : {}),
        ...(endDate.trim() ? { endDate: endDate.trim() } : {}),
        note: note.trim(),
        ...(tags.length > 0 ? { tags } : {}),
        defaultVersionIndex: Math.min(defaultIdx, uploadedVersions.length - 1),
        versions: uploadedVersions,
      };

      const saveRes = await fetch("/__dev-art/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(piecePayload),
      });

      if (!saveRes.ok) {
        const errData = await saveRes.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to save artwork metadata.");
      }

      const data = (await saveRes.json()) as { piece: ArtPiece };
      onSaved?.(data.piece);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="art-upload-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="art-upload-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="art-upload-dialog">
        <header className="art-upload-header">
          <div>
            <h2 id="art-upload-modal-title">
              {isEditing ? "Edit Artwork" : "Add Artwork"}
            </h2>
            <p className="art-upload-subtitle">
              Local Dev Tool — saves media to <code>public/art/&lt;slug&gt;/</code> and
              updates <code>src/data/artworks.json</code>.
            </p>
          </div>
          <button
            type="button"
            className="art-modal-close-btn"
            onClick={onClose}
            disabled={saving}
            aria-label="Close uploader"
          >
            <FaTimes />
          </button>
        </header>

        <form className="art-upload-form" onSubmit={handleSubmit}>
          <div className="art-upload-grid">
            <label className="art-form-field">
              <span>Title *</span>
              <input
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g. Neon Skyline"
                required
              />
            </label>

            <label className="art-form-field">
              <span>Folder Slug</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="neon-skyline"
                disabled={isEditing}
              />
            </label>

            <label className="art-form-field">
              <span>Start Date</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDateTouched(true);
                  setStartDate(e.target.value);
                }}
              />
            </label>

            <label className="art-form-field">
              <span>End Date (optional)</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDateTouched(true);
                  setEndDate(e.target.value);
                }}
              />
            </label>
          </div>

          <label className="art-form-field">
            <span>Tags (comma-separated)</span>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Digital, Concept Art, Timelapse"
            />
          </label>

          <label className="art-form-field">
            <span>Notes &amp; Details</span>
            <textarea
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write about your process, tools, inspiration, or notes on this piece..."
            />
          </label>

          {/* Dropzone for adding versions */}
          <div
            className={`art-dropzone ${isDragging ? "is-dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <FaUpload className="art-dropzone-icon" aria-hidden="true" />
            <span>Drop images or videos here, or click to select files</span>
            <small>Supports PNG, JPG, WebP, GIF, MP4, WebM, MOV</small>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {/* Version list */}
          {versions.length > 0 && (
            <div className="art-upload-versions">
              <div className="art-upload-versions-header">
                <h3>Versions ({versions.length})</h3>
                <small>Star the version to show by default in the gallery grid.</small>
              </div>

              {versions.map((v, idx) => {
                const isCover = idx === defaultIdx;
                return (
                  <div
                    key={v.uid}
                    className={`art-upload-version-row ${isCover ? "is-cover" : ""}`}
                  >
                    <div className="art-upload-version-preview">
                      {v.type === "video" ? (
                        <>
                          <video src={v.previewUrl} muted playsInline preload="metadata" />
                          <span className="art-video-badge art-video-badge-thumb">
                            <FaPlay />
                          </span>
                        </>
                      ) : (
                        <img src={v.previewUrl} alt={v.label || `Version ${idx + 1}`} />
                      )}
                    </div>

                    <div className="art-upload-version-fields">
                      <div className="art-upload-version-inline">
                        <input
                          type="text"
                          value={v.label}
                          onChange={(e) =>
                            updateVersionField(idx, "label", e.target.value)
                          }
                          placeholder="Version label (e.g. Final, Sketch)"
                        />
                        <input
                          type="date"
                          value={v.date}
                          onChange={(e) =>
                            updateVersionField(idx, "date", e.target.value)
                          }
                          aria-label="Version date"
                        />
                      </div>
                      <input
                        type="text"
                        value={v.caption}
                        onChange={(e) =>
                          updateVersionField(idx, "caption", e.target.value)
                        }
                        placeholder="Optional caption for this version..."
                      />
                    </div>

                    <div className="art-upload-version-controls">
                      <button
                        type="button"
                        className={`art-ctrl-btn ${isCover ? "is-active-star" : ""}`}
                        title="Set as default gallery cover"
                        aria-label="Set as default gallery cover"
                        onClick={() => setDefaultIdx(idx)}
                      >
                        <FaStar />
                      </button>
                      <button
                        type="button"
                        className="art-ctrl-btn"
                        title="Move up"
                        aria-label="Move version up"
                        disabled={idx === 0}
                        onClick={() => moveVersion(idx, -1)}
                      >
                        <FaArrowUp />
                      </button>
                      <button
                        type="button"
                        className="art-ctrl-btn"
                        title="Move down"
                        aria-label="Move version down"
                        disabled={idx === versions.length - 1}
                        onClick={() => moveVersion(idx, 1)}
                      >
                        <FaArrowDown />
                      </button>
                      <button
                        type="button"
                        className="art-ctrl-btn art-ctrl-btn-danger"
                        title="Remove version"
                        aria-label="Remove version"
                        onClick={() => removeVersion(idx)}
                      >
                        <FaTrash />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {error && <p className="art-upload-error">{error}</p>}

          <footer className="art-upload-footer">
            <button
              type="button"
              className="art-btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="art-btn-primary" disabled={saving}>
              {saving ? "Saving..." : isEditing ? "Save Changes" : "Save Artwork"}
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
}
