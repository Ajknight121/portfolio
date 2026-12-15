import fs from "node:fs";
import path from "node:path";

const VIDEO_EXTENSIONS = new Set([".mp4", ".webm", ".mov", ".m4v", ".ogg"]);

function sanitizeSlug(raw) {
  const cleaned = String(raw || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || `artwork-${Date.now()}`;
}

function sanitizeFilename(raw) {
  const base = path.basename(String(raw || "file"));
  const ext = path.extname(base).toLowerCase();
  const stem = path
    .basename(base, path.extname(base))
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${stem || `media-${Date.now()}`}${ext}`;
}

function inferMediaType(filename) {
  const ext = path.extname(filename).toLowerCase();
  return VIDEO_EXTENSIONS.has(ext) ? "video" : "image";
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(payload));
}

// Read request from client site
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function isPathInside(parentDir, childPath) {
  const rel = path.relative(parentDir, childPath);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

export default function artUploaderPlugin() {
  return {
    name: "dev-art-uploader",
    apply: "serve",
    configureServer(server) {
      const rootDir = server.config.root;
      const publicArtRoot = path.resolve(rootDir, "public", "art");
      const artworksJsonPath = path.resolve(rootDir, "src", "data", "artworks.json");

      // Returns array of stored art
      const readCatalog = () => { 
        if (!fs.existsSync(artworksJsonPath)) return [];
        const raw = fs.readFileSync(artworksJsonPath, "utf8");
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      };

      const writeCatalog = (items) => {
        fs.mkdirSync(path.dirname(artworksJsonPath), { recursive: true });
        fs.writeFileSync(artworksJsonPath, `${JSON.stringify(items, null, 2)}\n`, "utf8");
      };

      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith("/__dev-art/")) {
          return next();
        }

        const urlObj = new URL(req.url, "http://localhost");
        const pathname = urlObj.pathname;

        try {
          if (pathname === "/__dev-art/upload" && req.method === "POST") {
            const slug = sanitizeSlug(urlObj.searchParams.get("slug"));
            const safeFilename = sanitizeFilename(urlObj.searchParams.get("filename"));
            const pieceDir = path.resolve(publicArtRoot, slug);
            const targetFile = path.resolve(pieceDir, safeFilename);

            if (!isPathInside(publicArtRoot, targetFile)) {
              return sendJson(res, 400, { error: "Invalid upload path." });
            }

            fs.mkdirSync(pieceDir, { recursive: true });

            await new Promise((resolve, reject) => {
              const out = fs.createWriteStream(targetFile);
              req.pipe(out);
              out.on("finish", resolve);
              out.on("error", reject);
              req.on("error", reject);
            });

            return sendJson(res, 200, {
              src: `/art/${slug}/${safeFilename}`,
              type: inferMediaType(safeFilename),
            });
          }

          if (pathname === "/__dev-art/save" && req.method === "POST") {
            const body = await readJsonBody(req);
            if (!body || !body.title || !Array.isArray(body.versions) || body.versions.length === 0) {
              return sendJson(res, 400, {
                error: "Artwork must include a title and at least one version.",
              });
            }

            const id = sanitizeSlug(body.id || body.title);
            const normalized = {
              id,
              title: String(body.title).trim(),
              ...(body.startDate ? { startDate: String(body.startDate).trim() } : {}),
              ...(body.endDate ? { endDate: String(body.endDate).trim() } : {}),
              note: String(body.note ?? ""),
              ...(Array.isArray(body.tags) && body.tags.length > 0
                ? { tags: body.tags.map((t) => String(t).trim()).filter(Boolean) }
                : {}),
              defaultVersionIndex: Number.isInteger(body.defaultVersionIndex)
                ? Math.max(0, Math.min(body.defaultVersionIndex, body.versions.length - 1))
                : 0,
              versions: body.versions.map((v, idx) => ({
                id: String(v.id || `v-${idx + 1}`),
                src: String(v.src),
                type: v.type === "video" || v.type === "image" ? v.type : inferMediaType(v.src),
                ...(v.label ? { label: String(v.label).trim() } : {}),
                ...(v.caption ? { caption: String(v.caption).trim() } : {}),
                ...(v.date ? { date: String(v.date).trim() } : {}),
                ...(v.poster ? { poster: String(v.poster).trim() } : {}),
              })),
            };

            const catalog = readCatalog();
            const existingIdx = catalog.findIndex((item) => item.id === id);
            if (existingIdx >= 0) {
              catalog[existingIdx] = normalized;
            } else {
              catalog.unshift(normalized);
            }
            writeCatalog(catalog);

            return sendJson(res, 200, { ok: true, piece: normalized });
          }

          if (pathname === "/__dev-art/delete" && req.method === "DELETE") {
            const id = urlObj.searchParams.get("id");
            const deleteFiles = urlObj.searchParams.get("deleteFiles") === "true";
            if (!id) {
              return sendJson(res, 400, { error: "Missing artwork id." });
            }

            const catalog = readCatalog();
            const nextCatalog = catalog.filter((item) => item.id !== id);
            writeCatalog(nextCatalog);

            if (deleteFiles) {
              const pieceDir = path.resolve(publicArtRoot, sanitizeSlug(id));
              if (isPathInside(publicArtRoot, pieceDir) && fs.existsSync(pieceDir)) {
                fs.rmSync(pieceDir, { recursive: true, force: true });
              }
            }

            return sendJson(res, 200, { ok: true });
          }

          return sendJson(res, 404, { error: "Unknown dev art endpoint." });
        } catch (err) {
          return sendJson(res, 500, {
            error: err instanceof Error ? err.message : "Internal server error",
          });
        }
      });
    },
  };
}
