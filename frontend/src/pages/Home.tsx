import { lazy, Suspense, useEffect, useState } from "react";
import { FaLinkedin, FaGithub, FaPlus } from "react-icons/fa";
import { Link } from "react-router-dom";
import LazyImage from "../components/LazyImage";
import Project from "../components/Project";
import { projects } from "../data/projects";
import type { CodeProject } from "../types/project";

const DevProjectUploadModal = import.meta.env.DEV
  ? lazy(() => import("../components/ProjectUploadModal"))
  : null;

function Home() {
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<CodeProject | null>(null);
  const [hasNewDraft, setHasNewDraft] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let cancelled = false;
    void import("../utils/projectDraftStore").then(({ hasProjectDraft }) =>
      hasProjectDraft("new").then((exists) => {
        if (!cancelled) setHasNewDraft(exists);
      })
    );
    return () => {
      cancelled = true;
    };
  }, [uploadModalOpen]);

  const persistOrder = async (orderedIds: string[]) => {
    if (!import.meta.env.DEV) return;
    await fetch("/__dev-projects/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: orderedIds }),
    });
  };

  const handleMoveProject = async (project: CodeProject, delta: -1 | 1) => {
    if (!import.meta.env.DEV) return;
    const idx = projects.findIndex((p) => p.id === project.id);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= projects.length) return;
    const ids = projects.map((p) => p.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(targetIdx, 0, moved);
    await persistOrder(ids);
  };

  const handleMoveProjectToPosition = async (
    project: CodeProject,
    nextPosition: number
  ) => {
    if (!import.meta.env.DEV) return;
    const fromIdx = projects.findIndex((p) => p.id === project.id);
    const toIdx = Math.max(0, Math.min(projects.length - 1, nextPosition - 1));
    if (fromIdx === -1 || fromIdx === toIdx) return;
    const ids = projects.map((p) => p.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    await persistOrder(ids);
  };

  const handleDropReorder = async (
    targetProject: CodeProject,
    e: React.DragEvent<HTMLElement>
  ) => {
    e.preventDefault();
    setDragOverId(null);
    if (!import.meta.env.DEV || !draggingId || draggingId === targetProject.id) {
      setDraggingId(null);
      return;
    }

    const fromIdx = projects.findIndex((p) => p.id === draggingId);
    const toIdx = projects.findIndex((p) => p.id === targetProject.id);
    setDraggingId(null);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    const ids = projects.map((p) => p.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    await persistOrder(ids);
  };

  const handleTogglePrivate = async (project: CodeProject) => {
    if (!import.meta.env.DEV) return;
    await fetch("/__dev-projects/privacy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: project.id,
        isPrivate: !project.isPrivate,
      }),
    });
  };

  const handleDeleteProject = async (project: CodeProject) => {
    if (!import.meta.env.DEV) return;
    const confirmed = window.confirm(
      `Delete "${project.title}" from projects.json? (Any uploaded files inside public/projects/${project.id}/ will also be removed.)`
    );
    if (!confirmed) return;

    const params = new URLSearchParams({
      id: project.id,
      deleteFiles: "true",
    });
    await fetch(`/__dev-projects/delete?${params.toString()}`, {
      method: "DELETE",
    });
  };

  const privateCount = import.meta.env.DEV
    ? projects.filter((p) => p.isPrivate).length
    : 0;
  const publicCount = projects.length - privateCount;

  return (
    <>
      {/* <!-- Hero section --> */}
      <section id="hero-section">
        <div className="hero-content">
          <div className="container hero">
            <LazyImage className="hero-img" src="/img/Knight_Adrian high_comp.jpg" />
            <h1>Adrian O. Knight</h1>
            <h6>More than an A.O.K. developer</h6>
          </div>
        </div>
      </section>

      <div
        className="page-content"
        data-bs-spy="scroll"
        data-bs-target=".navbar"
        data-bs-offset="0"
      >
        {/* <!-- Mission/Meet-me section --> */}
        <div id="mission-target"></div>
        <section id="mission-section" className="text-center">
          <h4>About</h4>
          <div className="container row text-left">
            <div className="col-sm small-hide">
              <LazyImage src="/img/chicago-il-skyline-night.jpg" />
            </div>
            <div className="col-sm about-me-box">
              <h3>Hello, I'm Adrian!</h3>
              <p>
                I'm a computer science master's graduate! I completed a Human-Computer Interaction thesis through research with the Wearable Tech &amp; Sensory Enhancement Lab (WTSE){" "}
                supporting rehabilitation of tongue control through the Tongue Trackpad!
              </p>
              <p>
                I believe web technology has matured a great deal, giving us the tools to create highly capable projects within the browser. I enjoy teaching web development and fostering collaboration on functional projects.
                I'm particularly interested in interactive websites and making sure they have high usability across screen sizes.
              </p>
              <p>
                Programming Languages: TypeScript, Java, Python, C#, JavaScript, C++, SQL, HTML, CSS, Gamemaker
              </p>
              <p>Frameworks &amp; Tools: React, Node.js, Express.js, Next.js, Astro, Unity, TailwindCSS Agile, Git</p>
            </div>
          </div>
          <div className="contact row justify-content-center gap-3">
            <a className="col-auto" href="https://www.linkedin.com/in/adrian-o-knight/">
              <FaLinkedin />
            </a>
            <a className="col-auto" href="https://github.com/Ajknight121">
              <FaGithub />
            </a>
          </div>
        </section>

        {/* <!-- Projects section --> */}
        <div id="projects-target"></div>
        <section id="projects-section">
          <h4 className="text-center">Project Short List</h4>

          {import.meta.env.DEV && (
            <div className="projects-dev-toolbar">
              <div className="projects-dev-toolbar-info">
                <p className="projects-count">
                  {projects.length} {projects.length === 1 ? "Project" : "Projects"}
                  {privateCount > 0 && (
                    <span className="projects-count-sub">
                      {" "}
                      ({publicCount} public, {privateCount} private)
                    </span>
                  )}
                </p>
                {projects.length > 1 && (
                  <p className="projects-dev-hint">
                    Type a position number, drag cards, or use arrows to reorder • Eye toggles
                    public/private • Pencil edits text &amp; slides
                  </p>
                )}
              </div>

              <button
                type="button"
                className="projects-add-btn"
                onClick={() => {
                  setEditingProject(null);
                  setUploadModalOpen(true);
                }}
              >
                <FaPlus aria-hidden="true" />
                <span>{hasNewDraft ? "Resume Draft" : "Add Project"}</span>
              </button>
            </div>
          )}

          {projects.length === 0 ? (
            <div className="projects-empty">
              <p>
                {import.meta.env.DEV
                  ? 'Click "Add Project" above to add a web or code project.'
                  : "More projects coming soon!"}
              </p>
            </div>
          ) : (
            <div className="projects">
              {projects.map((project, idx) => (
                <Project
                  key={project.id}
                  project={project}
                  position={idx + 1}
                  totalCount={projects.length}
                  canMovePrev={idx > 0}
                  canMoveNext={idx < projects.length - 1}
                  isDragging={draggingId === project.id}
                  isDragOver={dragOverId === project.id && draggingId !== project.id}
                  onMoveToPosition={
                    import.meta.env.DEV
                      ? (target, nextPos) =>
                          void handleMoveProjectToPosition(target, nextPos)
                      : undefined
                  }
                  onMovePrev={
                    import.meta.env.DEV
                      ? (target) => void handleMoveProject(target, -1)
                      : undefined
                  }
                  onMoveNext={
                    import.meta.env.DEV
                      ? (target) => void handleMoveProject(target, 1)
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
                          setEditingProject(target);
                          setUploadModalOpen(true);
                        }
                      : undefined
                  }
                  onDelete={import.meta.env.DEV ? handleDeleteProject : undefined}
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
            </div>
          )}

          <div className="project-notice-wrap">
            <div className="notice">More projects and descriptions to be added</div>
          </div>
        </section>

        {/* <!-- Footer section --> */}
        <section id="footer-section">
          <div className="footer-content">
            <a className="" href="https://www.linkedin.com/in/adrian-o-knight/">
              <FaLinkedin />
              LinkedIn
            </a>
            © Adrian Knight
            <a className="" href="https://github.com/Ajknight121">
              <FaGithub />
              GitHub
            </a>
            <Link className="" to="/resume" style={{ cursor: "pointer" }}>
              Resume
            </Link>
          </div>
        </section>
      </div>

      {import.meta.env.DEV && DevProjectUploadModal && uploadModalOpen && (
        <Suspense fallback={null}>
          <DevProjectUploadModal
            initialProject={editingProject}
            onDraftChange={setHasNewDraft}
            onClose={() => {
              setUploadModalOpen(false);
              setEditingProject(null);
            }}
          />
        </Suspense>
      )}
    </>
  );
}

export default Home;
