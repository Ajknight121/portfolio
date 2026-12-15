import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaPlus } from "react-icons/fa";
import { artworks } from "../data/artworks";
import type { ArtPiece } from "../types/art";
import Art from "../components/Art";
import ArtDetailModal from "../components/ArtDetailModal";
import YesNo from "../components/YesNo";
import "../gallery.css";


const DevArtUploadModal = import.meta.env.DEV
  ? lazy(() => import("../components/ArtUploadModal"))
  : null;

interface ExpandedArtState {
  piece: ArtPiece;
  originRect: DOMRect;
  originMediaEl: HTMLElement;
  triggerEl: HTMLElement;
  autoPlay?: boolean;
}

export default function Gallery() {
  const [expanded, setExpanded] = useState<ExpandedArtState | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [editingPiece, setEditingPiece] = useState<ArtPiece | null>(null);
  const [hasNewDraft, setHasNewDraft] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let cancelled = false;
    void import("../utils/artDraftStore").then(({ hasArtDraft }) =>
      hasArtDraft("new").then((exists) => {
        if (!cancelled) setHasNewDraft(exists);
      })
    );
    return () => {
      cancelled = true;
    };
  }, [uploadModalOpen]);

  const handleSelectArt = (
    piece: ArtPiece,
    originRect: DOMRect,
    originMediaEl: HTMLElement,
    triggerEl: HTMLElement,
    options?: { autoPlay?: boolean }
  ) => {
    setExpanded({
      piece,
      originRect,
      originMediaEl,
      triggerEl,
      autoPlay: options?.autoPlay,
    });
  };

  const persistOrder = async (orderedIds: string[]) => {
    if (!import.meta.env.DEV) return;
    await fetch("/__dev-art/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: orderedIds }),
    });
  };

  const handleMoveArt = async (piece: ArtPiece, delta: -1 | 1) => {
    if (!import.meta.env.DEV) return;
    const idx = artworks.findIndex((a) => a.id === piece.id);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= artworks.length) return;
    const ids = artworks.map((a) => a.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(targetIdx, 0, moved);
    await persistOrder(ids);
  };

  const handleMoveArtToPosition = async (
    piece: ArtPiece,
    nextPosition: number
  ) => {
    if (!import.meta.env.DEV) return;
    const fromIdx = artworks.findIndex((a) => a.id === piece.id);
    const toIdx = Math.max(0, Math.min(artworks.length - 1, nextPosition - 1));
    if (fromIdx === -1 || fromIdx === toIdx) return;
    const ids = artworks.map((a) => a.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    await persistOrder(ids);
  };

  const handleDropReorder = async (
    targetPiece: ArtPiece,
    e: React.DragEvent<HTMLElement>
  ) => {
    e.preventDefault();
    setDragOverId(null);
    if (!import.meta.env.DEV || !draggingId || draggingId === targetPiece.id) {
      setDraggingId(null);
      return;
    }

    const fromIdx = artworks.findIndex((a) => a.id === draggingId);
    const toIdx = artworks.findIndex((a) => a.id === targetPiece.id);
    setDraggingId(null);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    const ids = artworks.map((a) => a.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    await persistOrder(ids);
  };

  const handleTogglePrivate = async (piece: ArtPiece) => {
    if (!import.meta.env.DEV) return;
    await fetch("/__dev-art/privacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: piece.id,
        isPrivate: !piece.isPrivate,
      }),
    });
  };

  const handleDeleteArt = async (piece: ArtPiece) => {
    if (!import.meta.env.DEV) return;
    const confirmed = window.confirm(
      `Delete "${piece.title}" from artworks.json? (Any files inside public/art/${piece.id}/ will also be removed.)`
    );
    if (!confirmed) return;

    const params = new URLSearchParams({
      id: piece.id,
      deleteFiles: "true",
    });
    await fetch(`/__dev-art/delete?${params.toString()}`, {
      method: "DELETE",
    });
  };

  const privateCount = import.meta.env.DEV
    ? artworks.filter((a) => a.isPrivate).length
    : 0;
  const publicCount = artworks.length - privateCount;

  return (
    <div className="gallery-page">
      <section
        id="hero-section"
        style={{ height: "18vh", minHeight: "150px", margin: 0 }}
      >
        <div
          className="hero-content"
          style={{
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div className="container hero text-center">
            <h1 className="page-label" style={{ padding: "4px 14px", display: "inline-block" }}>
              Art Gallery
            </h1>
            <div>
              <Link
                className="navbar-link"
                to="/"
                style={{ display: "inline-block", position: "relative", zIndex: 9000 }}
              >
                Back to Home
              </Link>
            </div>
          </div>
        </div>
      </section>

      <main className="gallery-main">
        <div className="gallery-toolbar">
          <div className="gallery-toolbar-info">
            <p className="gallery-count">
              {artworks.length} {artworks.length === 1 ? "Piece" : "Pieces"}
              {import.meta.env.DEV && privateCount > 0 && (
                <span className="gallery-count-sub">
                  {" "}
                  ({publicCount} public, {privateCount} private)
                </span>
              )}
            </p>
            <h3>
              A collection my art! I do art for myself! I do art for fun!!
            </h3>
            Want to talk about games, art, or music? Reach me on discord @Ajknight with a note so I know you're real
            <p>*Works mostly in order of creation, don't trust the dates!</p>
            <div style={{marginTop: "-10px"}}>**Click images for larger view</div>
            
            {import.meta.env.DEV && artworks.length > 1 && (
              <p className="gallery-dev-hint">
                Type a position number, drag cards, or use arrows to reorder • Eye toggles public/private
              </p>
            )}
          </div>

          {import.meta.env.DEV && (
            <button
              type="button"
              className="gallery-add-btn"
              onClick={() => {
                setEditingPiece(null);
                setUploadModalOpen(true);
              }}
            >
              <FaPlus aria-hidden="true" />
              <span>{hasNewDraft ? "Resume Draft" : "Add Artwork"}</span>
            </button>
          )}
        </div>

        {artworks.length === 0 ? (
          <div className="gallery-empty">
            <h2>No artworks yet</h2>
            <p>
              {import.meta.env.DEV
                ? 'Click "Add Artwork" above to upload images or videos and write notes.'
                : "Check back soon for new pieces!"}
            </p>
          </div>
        ) : (
          <section className="art-display" aria-label="Artwork gallery">
            {artworks.map((piece, idx) => (
              <Art
                key={piece.id}
                artContent={piece}
                isExpanded={expanded?.piece.id === piece.id}
                position={idx + 1}
                totalCount={artworks.length}
                canMovePrev={idx > 0}
                canMoveNext={idx < artworks.length - 1}
                isDragging={draggingId === piece.id}
                isDragOver={dragOverId === piece.id && draggingId !== piece.id}
                onSelect={handleSelectArt}
                onMoveToPosition={
                  import.meta.env.DEV
                    ? (target, nextPos) =>
                        void handleMoveArtToPosition(target, nextPos)
                    : undefined
                }
                onMovePrev={
                  import.meta.env.DEV
                    ? (target) => void handleMoveArt(target, -1)
                    : undefined
                }
                onMoveNext={
                  import.meta.env.DEV
                    ? (target) => void handleMoveArt(target, 1)
                    : undefined
                }
                onTogglePrivate={
                  import.meta.env.DEV
                    ? (target) => void handleTogglePrivate(target)
                    : undefined
                }
                onEdit={
                  import.meta.env.DEV
                    ? (target) => {
                        setEditingPiece(target);
                        setUploadModalOpen(true);
                      }
                    : undefined
                }
                onDelete={import.meta.env.DEV ? handleDeleteArt : undefined}
                onDragStart={
                  import.meta.env.DEV
                    ? (target) => setDraggingId(target.id)
                    : undefined
                }
                onDragOver={
                  import.meta.env.DEV
                    ? (target, e) => {
                        e.preventDefault();
                        if (dragOverId !== target.id) setDragOverId(target.id);
                      }
                    : undefined
                }
                onDrop={
                  import.meta.env.DEV
                    ? (target, e) => void handleDropReorder(target, e)
                    : undefined
                }
                onDragEnd={
                  import.meta.env.DEV
                    ? () => {
                        setDraggingId(null);
                        setDragOverId(null);
                      }
                    : undefined
                }
              />
            ))}
          </section>
        )}
      </main>
      <div className="gallery-extra-video">
        <video
          src="/img/startLiving.mp4"
          controls
          playsInline
          preload="metadata"
        >
          Your browser does not support video playback.
        </video>
        <a
          href="https://instagram.com/p/Dg2ZEFVRVPK/"
          target="_blank"
          rel="noopener noreferrer"
        >
          https://instagram.com/p/Dg2ZEFVRVPK/
        </a>
          <p>There continue to be challenges between me and feeling like i'm truly living my life, namely lack of job and car troubles. But I have been building a greater sense of invigoration embracing <b>ALL</b> the things I love and showing it.
          I've had the nagging thought that I must appear perfect and appropriate on social media but that place is not real.
          <p>I love art & music, I love dramatic and funny things, and I love all those guys with paws and claws.
          I want to wake up to do things I love to do, I want my work to be done for more chances to do things I love. I'm not an introvert and i'm no extrovert but I love my friends and I'd like to share more of my things even when they are incomplete and be able to talk about them.</p>
          <p>Would I like if this site instead was flooded with people?</p> <p><YesNo style={{fontWeight:"bolder"}} styleYes={{color: "red"}} styleNo={{color:"green"}}/>.</p>
          But I don't care as I've done this art and will continue to do art firstly for myself.
          </p>
        
      </div>

      {expanded && (
        <ArtDetailModal
          piece={expanded.piece}
          originRect={expanded.originRect}
          originMediaEl={expanded.originMediaEl}
          triggerEl={expanded.triggerEl}
          autoPlay={expanded.autoPlay}
          onClose={() => setExpanded(null)}
        />
      )}

      {import.meta.env.DEV && DevArtUploadModal && uploadModalOpen && (
        <Suspense fallback={null}>
          <DevArtUploadModal
            initialPiece={editingPiece}
            onDraftChange={setHasNewDraft}
            onClose={() => {
              setUploadModalOpen(false);
              setEditingPiece(null);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
