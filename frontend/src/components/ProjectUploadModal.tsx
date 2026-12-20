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
import type { CodeProject, ProjectMediaType } from "../types/project";
import {
  getDefaultProjectMediaIndex,
  inferProjectMediaType,
} from "../data/projects";
import {
  extractYouTubeId,
  getYouTubeThumbnailUrl,
  getYouTubeWatchUrl,
} from "../utils/youtube";
import {
  deleteProjectDraft,
  loadProjectDraft,
  saveProjectDraft,
  type StoredProjectDraft,
} from "../utils/projectDraftStore";
import OrderNumberInput from "./OrderNumberInput";

interface ProjectUploadModalProps {
  initialProject?: CodeProject | null;
  onClose: () => void;
  onSaved?: (project: CodeProject) => void;
  onDraftChange?: (hasDraft: boolean) => void;
}

interface DraftMediaItem {
  uid: string;
  id: string;
  file?: File;
  previewUrl: string;
  existingSrc?: string;
  type: ProjectMediaType;
  caption: string;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function previewUrlForExistingMedia(
  src: string,
  type: ProjectMediaType
): string {
  if (type === "youtube") {
    const ytId = extractYouTubeId(src);
    if (ytId) return getYouTubeThumbnailUrl(ytId);
  }
  return src;
}

function buildInitialMedia(
  initialProject?: CodeProject | null
): DraftMediaItem[] {
  return (initialProject?.media ?? []).map((item, idx) => {
    const type = item.type || inferProjectMediaType(item.src);
    return {
      uid: `existing-${idx}-${item.id}`,
      id: item.id,
      existingSrc: item.src,
      previewUrl: previewUrlForExistingMedia(item.src, type),
      type,
      caption: item.caption ?? "",
    };
  });
}

function hasAnyDraftContent(draft: StoredProjectDraft): boolean {
  return Boolean(
    draft.title.trim() ||
      draft.slug.trim() ||
      draft.subtitle.trim() ||
      draft.date.trim() ||
      draft.liveUrl.trim() ||
      draft.githubUrl.trim() ||
      draft.techStackText.trim() ||
      draft.shortDescription.trim() ||
      draft.isPrivate ||
      draft.media.length > 0
  );
}

function shouldPersistDraft(
  draft: StoredProjectDraft,
  initialProject?: CodeProject | null
): boolean {
  if (!initialProject) {
    return hasAnyDraftContent(draft);
  }
  if (
    draft.title !== (initialProject.title ?? "") ||
    draft.subtitle !== (initialProject.subtitle ?? "") ||
    draft.date !== (initialProject.date ?? "") ||
    draft.liveUrl !== (initialProject.liveUrl ?? "") ||
    draft.githubUrl !== (initialProject.githubUrl ?? "") ||
    draft.techStackText !== (initialProject.techStack?.join(", ") ?? "") ||
    draft.shortDescription !== (initialProject.shortDescription ?? "") ||
    Boolean(draft.isPrivate) !== Boolean(initialProject.isPrivate) ||
    draft.defaultIdx !== getDefaultProjectMediaIndex(initialProject) ||
    draft.media.length !== initialProject.media.length
  ) {
    return true;
  }
  return draft.media.some((m, idx) => {
    const orig = initialProject.media[idx];
    return (
      Boolean(m.file) ||
      m.existingSrc !== orig.src ||
      m.caption !== (orig.caption ?? "")
    );
  });
}

export default function ProjectUploadModal({
  initialProject,
  onClose,
  onSaved,
  onDraftChange,
}: ProjectUploadModalProps) {
  const isEditing = Boolean(initialProject);
  const draftKey = initialProject ? `edit:${initialProject.id}` : "new";

  const [title, setTitle] = useState(initialProject?.title ?? "");
  const [slug, setSlug] = useState(initialProject?.id ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initialProject));
  const [subtitle, setSubtitle] = useState(initialProject?.subtitle ?? "");
  const [date, setDate] = useState(initialProject?.date ?? "");
  const [liveUrl, setLiveUrl] = useState(initialProject?.liveUrl ?? "");
  const [githubUrl, setGithubUrl] = useState(initialProject?.githubUrl ?? "");
  const [techStackText, setTechStackText] = useState(
    initialProject?.techStack?.join(", ") ?? ""
  );
  const [shortDescription, setShortDescription] = useState(
    initialProject?.shortDescription ?? ""
  );
  const [isPrivate, setIsPrivate] = useState(Boolean(initialProject?.isPrivate));
  const [defaultIdx, setDefaultIdx] = useState<number>(
    initialProject ? getDefaultProjectMediaIndex(initialProject) : 0
  );
  const [media, setMedia] = useState<DraftMediaItem[]>(() =>
    buildInitialMedia(initialProject)
  );

  const [draftLoaded, setDraftLoaded] = useState(false);
  const [draftStatus, setDraftStatus] = useState<"idle" | "restored" | "saved">(
    "idle"
  );
  const [isDragging, setIsDragging] = useState(false);
  const [youtubeUrlInput, setYoutubeUrlInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const createdUrlsRef = useRef<string[]>([]);
  const skipPersistOnCloseRef = useRef(false);
  const latestDraftRef = useRef<StoredProjectDraft | null>(null);

  // Restore saved draft from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const stored = await loadProjectDraft(draftKey);
      if (cancelled) return;

      if (stored && hasAnyDraftContent(stored)) {
        setTitle(stored.title);
        setSlug(stored.slug);
        setSlugTouched(stored.slugTouched);
        setSubtitle(stored.subtitle);
        setDate(stored.date);
        setLiveUrl(stored.liveUrl);
        setGithubUrl(stored.githubUrl);
        setTechStackText(stored.techStackText);
        setShortDescription(stored.shortDescription);
        setIsPrivate(Boolean(stored.isPrivate));
        setDefaultIdx(stored.defaultIdx);
        setMedia(
          stored.media.map((m) => {
            let previewUrl = previewUrlForExistingMedia(
              m.existingSrc || "",
              m.type
            );
            if (m.file) {
              previewUrl = URL.createObjectURL(m.file);
              createdUrlsRef.current.push(previewUrl);
            }
            return {
              ...m,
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

  // Auto-save debounced draft snapshot to IndexedDB
  useEffect(() => {
    if (!draftLoaded || skipPersistOnCloseRef.current) return;

    const snapshot: StoredProjectDraft = {
      key: draftKey,
      updatedAt: Date.now(),
      title,
      slug,
      slugTouched,
      subtitle,
      date,
      liveUrl,
      githubUrl,
      techStackText,
      shortDescription,
      isPrivate,
      defaultIdx,
      media: media.map((m) => ({
        uid: m.uid,
        id: m.id,
        file: m.file,
        existingSrc: m.existingSrc,
        type: m.type,
        caption: m.caption,
      })),
    };

    latestDraftRef.current = snapshot;

    const timer = window.setTimeout(() => {
      if (skipPersistOnCloseRef.current) return;
      if (shouldPersistDraft(snapshot, initialProject)) {
        void saveProjectDraft(snapshot).then(() => {
          setDraftStatus("saved");
          if (!isEditing) onDraftChange?.(true);
        });
      } else {
        void deleteProjectDraft(draftKey).then(() => {
          setDraftStatus("idle");
          if (!isEditing) onDraftChange?.(false);
        });
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [
    date,
    defaultIdx,
    draftKey,
    draftLoaded,
    githubUrl,
    initialProject,
    isEditing,
    isPrivate,
    liveUrl,
    media,
    onDraftChange,
    shortDescription,
    slug,
    slugTouched,
    subtitle,
    techStackText,
    title,
  ]);

  const handleCloseKeepingDraft = useCallback(() => {
    if (saving) return;
    const latest = latestDraftRef.current;
    if (draftLoaded && !skipPersistOnCloseRef.current && latest) {
      if (shouldPersistDraft(latest, initialProject)) {
        void saveProjectDraft(latest).then(() => {
          if (!isEditing) onDraftChange?.(true);
        });
      } else {
        void deleteProjectDraft(draftKey).then(() => {
          if (!isEditing) onDraftChange?.(false);
        });
      }
    }
    onClose();
  }, [
    draftKey,
    draftLoaded,
    initialProject,
    isEditing,
    onClose,
    onDraftChange,
    saving,
  ]);

  const handleDiscardDraft = async () => {
    if (saving) return;
    const confirmed = window.confirm(
      isEditing
        ? "Discard your unsaved edits and revert to the saved project?"
        : "Discard this draft and clear all fields and queued files?"
    );
    if (!confirmed) return;

    skipPersistOnCloseRef.current = true;
    await deleteProjectDraft(draftKey);
    if (!isEditing) onDraftChange?.(false);

    createdUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    createdUrlsRef.current = [];

    setTitle(initialProject?.title ?? "");
    setSlug(initialProject?.id ?? "");
    setSlugTouched(Boolean(initialProject));
    setSubtitle(initialProject?.subtitle ?? "");
    setDate(initialProject?.date ?? "");
    setLiveUrl(initialProject?.liveUrl ?? "");
    setGithubUrl(initialProject?.githubUrl ?? "");
    setTechStackText(initialProject?.techStack?.join(", ") ?? "");
    setShortDescription(initialProject?.shortDescription ?? "");
    setIsPrivate(Boolean(initialProject?.isPrivate));
    setDefaultIdx(
      initialProject ? getDefaultProjectMediaIndex(initialProject) : 0
    );
    setMedia(buildInitialMedia(initialProject));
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

  const addFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/")
    );
    if (!files.length) return;

    const added: DraftMediaItem[] = files.map((file, idx) => {
      const previewUrl = URL.createObjectURL(file);
      createdUrlsRef.current.push(previewUrl);
      const type: ProjectMediaType = file.type.startsWith("video/")
        ? "video"
        : inferProjectMediaType(file.name);
      return {
        uid: `file-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
        id: `m-${Date.now()}-${idx + 1}`,
        file,
        previewUrl,
        type,
        caption: "",
      };
    });

    setMedia((prev) => [...prev, ...added]);
    setError(null);
  };

  const handleAddYouTubeSlide = () => {
    const raw = youtubeUrlInput.trim();
    if (!raw) return;
    const ytId = extractYouTubeId(raw);
    if (!ytId) {
      setError(
        "Could not recognize that YouTube link. Paste a youtube.com/watch, youtu.be, shorts, or embed URL."
      );
      return;
    }

    const newItem: DraftMediaItem = {
      uid: `yt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      id: `yt-${ytId}`,
      existingSrc: getYouTubeWatchUrl(ytId),
      previewUrl: getYouTubeThumbnailUrl(ytId),
      type: "youtube",
      caption: "",
    };

    setMedia((prev) => [...prev, newItem]);
    setYoutubeUrlInput("");
    setError(null);
  };

  const moveMediaToIndex = (fromIdx: number, toIdx: number) => {
    const clampedTo = Math.max(0, Math.min(media.length - 1, toIdx));
    if (fromIdx < 0 || fromIdx >= media.length || fromIdx === clampedTo) {
      return;
    }
    const coverUid = media[defaultIdx]?.uid;
    const next = [...media];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(clampedTo, 0, moved);
    setMedia(next);
    if (coverUid) {
      const nextDefault = next.findIndex((item) => item.uid === coverUid);
      if (nextDefault >= 0) setDefaultIdx(nextDefault);
    }
  };

  const moveMedia = (idx: number, delta: -1 | 1) => {
    moveMediaToIndex(idx, idx + delta);
  };

  const removeMedia = (idx: number) => {
    setMedia((prev) => {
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

  const updateCaption = (idx: number, caption: string) => {
    setMedia((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, caption } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Please enter a title for the project.");
      return;
    }
    if (media.length === 0) {
      setError("Please add at least one image or video slide.");
      return;
    }

    const finalSlug = slugify(slug || trimmedTitle) || `project-${Date.now()}`;
    setSaving(true);

    try {
      const uploadedMedia = [];
      for (let i = 0; i < media.length; i++) {
        const item = media[i];
        let finalSrc = item.existingSrc || "";
        let finalType = item.type;

        if (item.file) {
          const params = new URLSearchParams({
            slug: finalSlug,
            filename: item.file.name,
          });
          const res = await fetch(
            `/__dev-projects/upload?${params.toString()}`,
            {
              method: "POST",
              body: item.file,
            }
          );
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(
              errData.error || `Failed to upload ${item.file.name}`
            );
          }
          const uploaded = (await res.json()) as {
            src: string;
            type: ProjectMediaType;
          };
          finalSrc = uploaded.src;
          finalType = uploaded.type;
        }

        uploadedMedia.push({
          id: item.id || `m-${i + 1}`,
          src: finalSrc,
          type: finalType,
          ...(item.caption.trim() ? { caption: item.caption.trim() } : {}),
        });
      }

      const techStack = techStackText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const payload: CodeProject = {
        id: finalSlug,
        title: trimmedTitle,
        ...(subtitle.trim() ? { subtitle: subtitle.trim() } : {}),
        shortDescription: shortDescription.trim(),
        ...(liveUrl.trim() ? { liveUrl: liveUrl.trim() } : {}),
        ...(githubUrl.trim() ? { githubUrl: githubUrl.trim() } : {}),
        ...(techStack.length > 0 ? { techStack } : {}),
        ...(date.trim() ? { date: date.trim() } : {}),
        ...(isPrivate ? { isPrivate: true } : {}),
        defaultMediaIndex: Math.min(defaultIdx, uploadedMedia.length - 1),
        media: uploadedMedia,
      };

      const saveRes = await fetch("/__dev-projects/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!saveRes.ok) {
        const errData = await saveRes.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to save project metadata.");
      }

      const data = (await saveRes.json()) as { project: CodeProject };
      skipPersistOnCloseRef.current = true;
      await deleteProjectDraft(draftKey);
      if (!isEditing) onDraftChange?.(false);
      onSaved?.(data.project);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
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
          subtitle.trim() ||
          date.trim() ||
          liveUrl.trim() ||
          githubUrl.trim() ||
          techStackText.trim() ||
          shortDescription.trim() ||
          isPrivate ||
          media.length > 0
      ));

  return createPortal(
    <div
      className="project-upload-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-upload-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) {
          handleCloseKeepingDraft();
        }
      }}
    >
      <div className="project-upload-dialog">
        <header className="project-upload-header">
          <div>
            <div className="project-upload-title-row">
              <h2 id="project-upload-modal-title">
                {isEditing ? "Edit Project" : "Add Project"}
              </h2>
              {draftStatus !== "idle" && (
                <span className="project-draft-badge">
                  {draftStatus === "restored" ? "Draft restored" : "Draft saved"}
                </span>
              )}
            </div>
            <p className="project-upload-subtitle">
              Local Dev Tool — saves media to{" "}
              <code>public/projects/&lt;slug&gt;/</code> and updates{" "}
              <code>src/data/projects.json</code>. Drafts auto-save locally.
            </p>
          </div>
          <button
            type="button"
            className="project-modal-close-btn"
            onClick={handleCloseKeepingDraft}
            disabled={saving}
            aria-label="Close editor (keeps draft)"
          >
            <FaTimes />
          </button>
        </header>

        <form className="project-upload-form" onSubmit={handleSubmit}>
          <div className="project-upload-grid">
            <label className="project-form-field">
              <span>Title *</span>
              <input
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g. Idle Fire"
                required
              />
            </label>

            <label className="project-form-field">
              <span>Folder Slug</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="idle-fire"
                disabled={isEditing}
              />
            </label>

            <label className="project-form-field">
              <span>Subtitle / Tagline</span>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. Incremental clicker game"
              />
            </label>

            <label className="project-form-field">
              <span>Date / Timeframe (optional)</span>
              <input
                type="text"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                placeholder="e.g. 2025 or Spring 2025"
              />
            </label>

            <label className="project-form-field">
              <span>Live Site URL (optional)</span>
              <input
                type="url"
                value={liveUrl}
                onChange={(e) => setLiveUrl(e.target.value)}
                placeholder="https://example.com"
              />
            </label>

            <label className="project-form-field">
              <span>GitHub Repo URL (optional)</span>
              <input
                type="url"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="https://github.com/..."
              />
            </label>
          </div>

          <label className="project-form-field">
            <span>Tech Stack / Tags (comma-separated)</span>
            <input
              type="text"
              value={techStackText}
              onChange={(e) => setTechStackText(e.target.value)}
              placeholder="React, TypeScript, Node.js"
            />
          </label>

          <label className="project-form-field">
            <span>Short Description (separate paragraphs with a blank line)</span>
            <textarea
              rows={4}
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder="Describe what the project does, what makes it interesting, and how it was built..."
            />
          </label>

          <label className="project-checkbox-field">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
            />
            <span>
              <strong>Private</strong> — hide from public build (visible in
              local dev only)
            </span>
          </label>

          {/* Dropzone for slideshow images/videos */}
          <div
            className={`project-dropzone ${isDragging ? "is-dragging" : ""}`}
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
            <FaUpload className="project-dropzone-icon" aria-hidden="true" />
            <span>Drop screenshots, GIFs, or videos here, or click to select</span>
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

          {/* Optional YouTube link slide */}
          <div className="project-youtube-add-row">
            <FaYoutube
              className="project-youtube-input-icon"
              aria-hidden="true"
            />
            <input
              type="url"
              value={youtubeUrlInput}
              onChange={(e) => setYoutubeUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddYouTubeSlide();
                }
              }}
              placeholder="Or paste a YouTube demo link..."
              aria-label="YouTube demo link"
            />
            <button
              type="button"
              className="project-btn-secondary project-youtube-add-btn"
              onClick={handleAddYouTubeSlide}
              disabled={!youtubeUrlInput.trim()}
            >
              Add YouTube
            </button>
          </div>

          {/* Slide list */}
          {media.length > 0 && (
            <div className="project-upload-slides">
              <div className="project-upload-slides-header">
                <h3>Slideshow Media ({media.length})</h3>
                <small>Star the slide to show first on the home screen.</small>
              </div>

              {media.map((item, idx) => {
                const isDefault = idx === defaultIdx;
                return (
                  <div
                    key={item.uid}
                    className={`project-upload-slide-row ${isDefault ? "is-cover" : ""}`}
                  >
                    <div className="project-upload-slide-preview">
                      {item.type === "video" ? (
                        <>
                          <video
                            src={item.previewUrl}
                            muted
                            playsInline
                            preload="metadata"
                          />
                          <span className="project-media-thumb-badge">
                            <FaPlay />
                          </span>
                        </>
                      ) : item.type === "youtube" ? (
                        <>
                          <img
                            src={item.previewUrl}
                            alt={item.caption || `Slide ${idx + 1}`}
                          />
                          <span className="project-media-thumb-badge is-youtube">
                            <FaYoutube />
                          </span>
                        </>
                      ) : (
                        <img
                          src={item.previewUrl}
                          alt={item.caption || `Slide ${idx + 1}`}
                        />
                      )}
                    </div>

                    <div className="project-upload-slide-fields">
                      <input
                        type="text"
                        value={item.caption}
                        onChange={(e) => updateCaption(idx, e.target.value)}
                        placeholder="Optional alt text / caption for this slide..."
                      />
                    </div>

                    <div className="project-upload-slide-controls">
                      {media.length > 1 && (
                        <OrderNumberInput
                          position={idx + 1}
                          max={media.length}
                          ariaLabel={`Order position for slide ${idx + 1}`}
                          className="project-slide-order-input"
                          onCommit={(nextPos) =>
                            moveMediaToIndex(idx, nextPos - 1)
                          }
                        />
                      )}
                      <button
                        type="button"
                        className={`project-ctrl-btn ${isDefault ? "is-active-star" : ""}`}
                        title="Set as starting slide"
                        aria-label="Set as starting slide"
                        onClick={() => setDefaultIdx(idx)}
                      >
                        <FaStar />
                      </button>
                      <button
                        type="button"
                        className="project-ctrl-btn"
                        title="Move up"
                        aria-label="Move slide up"
                        disabled={idx === 0}
                        onClick={() => moveMedia(idx, -1)}
                      >
                        <FaArrowUp />
                      </button>
                      <button
                        type="button"
                        className="project-ctrl-btn"
                        title="Move down"
                        aria-label="Move slide down"
                        disabled={idx === media.length - 1}
                        onClick={() => moveMedia(idx, 1)}
                      >
                        <FaArrowDown />
                      </button>
                      <button
                        type="button"
                        className="project-ctrl-btn project-ctrl-btn-danger"
                        title="Remove slide"
                        aria-label="Remove slide"
                        onClick={() => removeMedia(idx)}
                      >
                        <FaTrash />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {error && <p className="project-upload-error">{error}</p>}

          <footer className="project-upload-footer">
            {hasDraftToDiscard && (
              <button
                type="button"
                className="project-btn-discard"
                onClick={() => void handleDiscardDraft()}
                disabled={saving}
              >
                Discard Draft
              </button>
            )}
            <div className="project-upload-footer-actions">
              <button
                type="button"
                className="project-btn-secondary"
                onClick={handleCloseKeepingDraft}
                disabled={saving}
              >
                Close
              </button>
              <button
                type="submit"
                className="project-btn-primary"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : isEditing
                    ? "Save Changes"
                    : "Save Project"}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>,
    document.body
  );
}
