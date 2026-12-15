import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { FaPlus } from "react-icons/fa";
import { artworks } from "../data/artworks";
import type { ArtPiece } from "../types/art";
import Art from "../components/Art";
import ArtDetailModal from "../components/ArtDetailModal";
import "../gallery.css";

const DevArtUploadModal = import.meta.env.DEV
  ? lazy(() => import("../components/ArtUploadModal"))
  : null;

interface ExpandedArtState {
  piece: ArtPiece;
  originRect: DOMRect;
  originMediaEl: HTMLElement;
  triggerEl: HTMLElement;
}

export default function Gallery() {
  const [expanded, setExpanded] = useState<ExpandedArtState | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [editingPiece, setEditingPiece] = useState<ArtPiece | null>(null);

  const handleSelectArt = (
    piece: ArtPiece,
    originRect: DOMRect,
    originMediaEl: HTMLElement,
    triggerEl: HTMLElement
  ) => {
    setExpanded({ piece, originRect, originMediaEl, triggerEl });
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
          <p className="gallery-count">
            {artworks.length} {artworks.length === 1 ? "Piece" : "Pieces"}
          </p>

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
              <span>Add Artwork</span>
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
            {artworks.map((piece) => (
              <Art
                key={piece.id}
                artContent={piece}
                isExpanded={expanded?.piece.id === piece.id}
                onSelect={handleSelectArt}
                onEdit={
                  import.meta.env.DEV
                    ? (target) => {
                        setEditingPiece(target);
                        setUploadModalOpen(true);
                      }
                    : undefined
                }
                onDelete={import.meta.env.DEV ? handleDeleteArt : undefined}
              />
            ))}
          </section>
        )}
      </main>

      {expanded && (
        <ArtDetailModal
          piece={expanded.piece}
          originRect={expanded.originRect}
          originMediaEl={expanded.originMediaEl}
          triggerEl={expanded.triggerEl}
          onClose={() => setExpanded(null)}
        />
      )}

      {import.meta.env.DEV && DevArtUploadModal && uploadModalOpen && (
        <Suspense fallback={null}>
          <DevArtUploadModal
            initialPiece={editingPiece}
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
