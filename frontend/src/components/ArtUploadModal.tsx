import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  FaArrowDown,
  FaArrowUp,
  FaPlay,
  FaStar,
  FaTimes,
  FaTrash,
  FaUpload,
  FaYoutube,
} from "react-icons/fa";
import type { ArtMediaType, ArtPiece } from "../types/art";
import { getDefaultVersionIndex, inferMediaType } from "../data/artworks";
import { extractFileDates } from "../utils/fileDates";
import {
  extractYouTubeId,
  getYouTubeThumbnailUrl,
  getYouTubeWatchUrl,
} from "../utils/youtube";
import {
  deleteArtDraft,
  loadArtDraft,
  saveArtDraft,
  type StoredArtDraft,
} from "../utils/artDraftStore";
import OrderNumberInput from "./OrderNumberInput";

interface ArtUploadModalProps {
  initialPiece?: ArtPiece | null;
  onClose: () => void;
  onSaved?: (piece: ArtPiece) => void;
  onDraftChange?: (hasDraft: boolean) => void;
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

function previewUrlForExistingVersion(src: string, type: ArtMediaType): string {
  if (type === "youtube") {
    const ytId = extractYouTubeId(src);
    if (ytId) return getYouTubeThumbnailUrl(ytId);
  }
  return src;
}

function buildInitialVersions(initialPiece?: ArtPiece | null): DraftVersion[] {
  return (initialPiece?.versions ?? []).map((v, idx) => {
    const type = v.type || inferMediaType(v.src);
    return {
      uid: `existing-${idx}-${v.id}`,
      id: v.id,
      existingSrc: v.src,
      previewUrl: previewUrlForExistingVersion(v.src, type),
      type,
      label: v.label ?? "",
      caption: v.caption ?? "",
      date: v.date ?? "",
    };
  });
}

function hasAnyDraftContent(draft: StoredArtDraft): boolean {
  return Boolean(
    draft.title.trim() ||
      draft.slug.trim() ||
      draft.startDate ||
      draft.endDate ||
      draft.tagsText.trim() ||
      draft.note.trim() ||
      draft.isPrivate ||
      draft.versions.length > 0
  );
}

function shouldPersistDraft(
  draft: StoredArtDraft,
  initialPiece?: ArtPiece | null
): boolean {
  if (!initialPiece) {
    return hasAnyDraftContent(draft);
  }
  if (
    draft.title !== (initialPiece.title ?? "") ||
    draft.startDate !== (initialPiece.startDate ?? "") ||
    draft.endDate !== (initialPiece.endDate ?? "") ||
    draft.tagsText !== (initialPiece.tags?.join(", ") ?? "") ||
    draft.note !== (initialPiece.note ?? "") ||
    Boolean(draft.isPrivate) !== Boolean(initialPiece.isPrivate) ||
    draft.defaultIdx !== getDefaultVersionIndex(initialPiece) ||
    draft.versions.length !== initialPiece.versions.length
  ) {
    return true;
  }
  return draft.versions.some((v, idx) => {
    const orig = initialPiece.versions[idx];
    return (
      Boolean(v.file) ||
      v.existingSrc !== orig.src ||
      v.label !== (orig.label ?? "") ||
      v.caption !== (orig.caption ?? "") ||
      v.date !== (orig.date ?? "")
    );
  });
}

export default function ArtUploadModal({
  initialPiece,
  onClose,
  onSaved,
  onDraftChange,
}: ArtUploadModalProps) {
  const isEditing = Boolean(initialPiece);
  const draftKey = initialPiece ? `edit:${initialPiece.id}` : "new";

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
  const [isPrivate, setIsPrivate] = useState(Boolean(initialPiece?.isPrivate));
  const [defaultIdx, setDefaultIdx] = useState<number>(
    initialPiece ? getDefaultVersionIndex(initialPiece) : 0
  );
  const [versions, setVersions] = useState<DraftVersion[]>(() =>
    buildInitialVersions(initialPiece)
  );

  const [draftLoaded, setDraftLoaded] = useState(false);
  const [draftStatus, setDraftStatus] = useState<
    "idle" | "restored" | "saved"
  >("idle");
  const [isDragging, setIsDragging] = useState(false);
  const [youtubeUrlInput, setYoutubeUrlInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const createdUrlsRef = useRef<string[]>([]);
  const skipPersistOnCloseRef = useRef(false);
  const latestDraftRef = useRef<StoredArtDraft | null>(null);

  // Restore saved draft from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const stored = await loadArtDraft(draftKey);
      if (cancelled) return;

      if (stored && hasAnyDraftContent(stored)) {
        setTitle(stored.title);
        setSlug(stored.slug);
        setSlugTouched(stored.slugTouched);
        setStartDate(stored.startDate);
        setStartDateTouched(stored.startDateTouched);
        setEndDate(stored.endDate);
        setEndDateTouched(stored.endDateTouched);
        setTagsText(stored.tagsText);
        setNote(stored.note);
        setIsPrivate(Boolean(stored.isPrivate));
        setDefaultIdx(stored.defaultIdx);
        setVersions(
          stored.versions.map((v) => {
            let previewUrl = previewUrlForExistingVersion(
              v.existingSrc || "",
              v.type
            );
            if (v.file) {
              previewUrl = URL.createObjectURL(v.file);
              createdUrlsRef.current.push(previewUrl);
            }
            return {
              ...v,
              previewUrl,
            };
          })
        );
        setDraftStatus("restored");
      }

      setDraftLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [draftKey]);

  // Build current draft snapshot & auto-save (debounced) to IndexedDB
  useEffect(() => {
    if (!draftLoaded || skipPersistOnCloseRef.current) return;

    const snapshot: StoredArtDraft = {
      key: draftKey,
      updatedAt: Date.now(),
      title,
      slug,
      slugTouched,
      startDate,
      startDateTouched,
      endDate,
      endDateTouched,
      tagsText,
      note,
      isPrivate,
      defaultIdx,
      versions: versions.map((v) => ({
        uid: v.uid,
        id: v.id,
        file: v.file,
        existingSrc: v.existingSrc,
        type: v.type,
        label: v.label,
        caption: v.caption,
        date: v.date,
        modifiedDate: v.modifiedDate,
      })),
    };

    latestDraftRef.current = snapshot;

    const timer = window.setTimeout(() => {
      if (skipPersistOnCloseRef.current) return;
      if (shouldPersistDraft(snapshot, initialPiece)) {
        void saveArtDraft(snapshot).then(() => {
          setDraftStatus("saved");
          if (!isEditing) onDraftChange?.(true);
        });
      } else {
        void deleteArtDraft(draftKey).then(() => {
          setDraftStatus("idle");
          if (!isEditing) onDraftChange?.(false);
        });
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [
    defaultIdx,
    draftKey,
    draftLoaded,
    endDate,
    endDateTouched,
    initialPiece,
    isEditing,
    isPrivate,
    note,
    onDraftChange,
    slug,
    slugTouched,
    startDate,
    startDateTouched,
    tagsText,
    title,
    versions,
  ]);

  // Flush any pending draft immediately when closing so fast clicks off never lose changes
  const handleCloseKeepingDraft = useCallback(() => {
    if (saving) return;
    const latest = latestDraftRef.current;
    if (draftLoaded && !skipPersistOnCloseRef.current && latest) {
      if (shouldPersistDraft(latest, initialPiece)) {
        void saveArtDraft(latest).then(() => {
          if (!isEditing) onDraftChange?.(true);
        });
      } else {
        void deleteArtDraft(draftKey).then(() => {
          if (!isEditing) onDraftChange?.(false);
        });
      }
    }
    onClose();
  }, [draftKey, draftLoaded, initialPiece, isEditing, onClose, onDraftChange, saving]);

  const handleDiscardDraft = async () => {
    if (saving) return;
    const confirmed = window.confirm(
      isEditing
        ? "Discard your unsaved edits and revert to the saved artwork?"
        : "Discard this draft and clear all fields and queued files?"
    );
    if (!confirmed) return;

    skipPersistOnCloseRef.current = true;
    await deleteArtDraft(draftKey);
    if (!isEditing) onDraftChange?.(false);

    // Revoke previously created object URLs and reset form cleanly
    createdUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    createdUrlsRef.current = [];

    setTitle(initialPiece?.title ?? "");
    setSlug(initialPiece?.id ?? "");
    setSlugTouched(Boolean(initialPiece));
    setStartDate(initialPiece?.startDate ?? "");
    setStartDateTouched(Boolean(initialPiece?.startDate));
    setEndDate(initialPiece?.endDate ?? "");
    setEndDateTouched(Boolean(initialPiece?.endDate));
    setTagsText(initialPiece?.tags?.join(", ") ?? "");
    setNote(initialPiece?.note ?? "");
    setIsPrivate(Boolean(initialPiece?.isPrivate));
    setDefaultIdx(initialPiece ? getDefaultVersionIndex(initialPiece) : 0);
    setVersions(buildInitialVersions(initialPiece));
    setDraftStatus("idle");
    setError(null);
    latestDraftRef.current = null;
    skipPersistOnCloseRef.current = false;
  };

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
        handleCloseKeepingDraft();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleCloseKeepingDraft, saving]);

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

  const handleAddYouTubeVersion = () => {
    const raw = youtubeUrlInput.trim();
    if (!raw) return;
    const ytId = extractYouTubeId(raw);
    if (!ytId) {
      setError(
        "Could not recognize that YouTube link. Paste a youtube.com/watch, youtu.be, shorts, or embed URL."
      );
      return;
    }

    const newVersion: DraftVersion = {
      uid: `yt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      id: `yt-${ytId}`,
      existingSrc: getYouTubeWatchUrl(ytId),
      previewUrl: getYouTubeThumbnailUrl(ytId),
      type: "youtube",
      label: "YouTube Video",
      caption: "",
      date: startDate || "",
    };

    setVersions((prev) => [...prev, newVersion]);
    setYoutubeUrlInput("");
    setError(null);
  };

  const moveVersionToIndex = (fromIdx: number, toIdx: number) => {
    const clampedTo = Math.max(0, Math.min(versions.length - 1, toIdx));
    if (fromIdx < 0 || fromIdx >= versions.length || fromIdx === clampedTo) {
      return;
    }
    const coverUid = versions[defaultIdx]?.uid;
    const next = [...versions];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(clampedTo, 0, moved);
    setVersions(next);
    if (coverUid) {
      const nextDefault = next.findIndex((item) => item.uid === coverUid);
      if (nextDefault >= 0) setDefaultIdx(nextDefault);
    }
  };

  const moveVersion = (idx: number, delta: -1 | 1) => {
    moveVersionToIndex(idx, idx + delta);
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
        ...(isPrivate ? { isPrivate: true } : {}),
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
      skipPersistOnCloseRef.current = true;
      await deleteArtDraft(draftKey);
      if (!isEditing) onDraftChange?.(false);
      onSaved?.(data.piece);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSaving(false);
    }
  };

  const hasDraftToDiscard =
    draftStatus !== "idle" ||
    (!isEditing &&
      Boolean(
        title.trim() ||
          slug.trim() ||
          startDate ||
          endDate ||
          tagsText.trim() ||
          note.trim() ||
          isPrivate ||
          versions.length > 0
      ));

  return createPortal(
    <div
      className="art-upload-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="art-upload-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) {
          handleCloseKeepingDraft();
        }
      }}
    >
      <div className="art-upload-dialog">
        <header className="art-upload-header">
          <div>
            <div className="art-upload-title-row">
              <h2 id="art-upload-modal-title">
                {isEditing ? "Edit Artwork" : "Add Artwork"}
              </h2>
              {draftStatus !== "idle" && (
                <span className="art-draft-badge">
                  {draftStatus === "restored" ? "Draft restored" : "Draft saved"}
                </span>
              )}
            </div>
            <p className="art-upload-subtitle">
              Local Dev Tool — saves media to <code>public/art/&lt;slug&gt;/</code> and
              updates <code>src/data/artworks.json</code>. Drafts auto-save locally.
            </p>
          </div>
          <button
            type="button"
            className="art-modal-close-btn"
            onClick={handleCloseKeepingDraft}
            disabled={saving}
            aria-label="Close uploader (keeps draft)"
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

          <label className="art-checkbox-field">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
            />
            <span>
              <strong>Private</strong> — hide from public build (visible in local dev only)
            </span>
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
              if (e.dataTransfer.files) void addFiles(e.dataTransfer.files);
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
                if (e.target.files) void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {/* Add YouTube link as a video version */}
          <div className="art-youtube-add-row">
            <FaYoutube className="art-youtube-input-icon" aria-hidden="true" />
            <input
              type="url"
              value={youtubeUrlInput}
              onChange={(e) => setYoutubeUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddYouTubeVersion();
                }
              }}
              placeholder="Or paste a YouTube link (watch, youtu.be, shorts, embed)..."
              aria-label="YouTube video link"
            />
            <button
              type="button"
              className="art-btn-secondary art-youtube-add-btn"
              onClick={handleAddYouTubeVersion}
              disabled={!youtubeUrlInput.trim()}
            >
              Add YouTube
            </button>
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
                      ) : v.type === "youtube" ? (
                        <>
                          <img src={v.previewUrl} alt={v.label || `Version ${idx + 1}`} />
                          <span className="art-video-badge art-video-badge-thumb art-youtube-badge">
                            <FaYoutube />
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
                      {versions.length > 1 && (
                        <OrderNumberInput
                          position={idx + 1}
                          max={versions.length}
                          ariaLabel={`Order position for version ${v.label || idx + 1}`}
                          className="art-version-order-input"
                          onCommit={(nextPos) =>
                            moveVersionToIndex(idx, nextPos - 1)
                          }
                        />
                      )}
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
            {hasDraftToDiscard && (
              <button
                type="button"
                className="art-btn-discard"
                onClick={() => void handleDiscardDraft()}
                disabled={saving}
              >
                Discard Draft
              </button>
            )}
            <div className="art-upload-footer-actions">
              <button
                type="button"
                className="art-btn-secondary"
                onClick={handleCloseKeepingDraft}
                disabled={saving}
              >
                Close
              </button>
              <button type="submit" className="art-btn-primary" disabled={saving}>
                {saving ? "Saving..." : isEditing ? "Save Changes" : "Save Artwork"}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
}
