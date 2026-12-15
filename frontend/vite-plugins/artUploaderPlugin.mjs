import fs from "node:fs";
import path from "node:path";

const VIDEO_EXTENSIONS = new Set([".mp4", ".webm", ".mov", ".m4v", ".ogg"]);
const NETSCAPE_LOOP_PREFIX = Buffer.from([
  0x21, 0xff, 0x0b,
  0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, // "NETSCAPE2.0"
  0x03, 0x01,
]);
const ANIMEXTS_LOOP_PREFIX = Buffer.from([
  0x21, 0xff, 0x0b,
  0x41, 0x4e, 0x49, 0x4d, 0x45, 0x58, 0x54, 0x53, 0x31, 0x2e, 0x30, // "ANIMEXTS1.0"
  0x03, 0x01,
]);
const INFINITE_LOOP_BLOCK = Buffer.concat([
  NETSCAPE_LOOP_PREFIX,
  Buffer.from([0x00, 0x00, 0x00]),
]);

function countGifGraphicControls(buf) {
  let count = 0;
  for (let i = 13; i + 3 < buf.length; i++) {
    if (buf[i] === 0x21 && buf[i + 1] === 0xf9 && buf[i + 2] === 0x04) {
      count++;
      if (count >= 2) return count;
    }
  }
  return count;
}

/**
 * Losslessly ensures an animated GIF loops forever (NETSCAPE2.0 loopCount = 0).
 * Never re-encodes frames or modifies single-frame static GIFs.
 */
function ensureGifLoopsForever(filePath) {
  if (!filePath.toLowerCase().endsWith(".gif") || !fs.existsSync(filePath)) {
    return false;
  }
  const buf = fs.readFileSync(filePath);
  if (buf.length < 14) return false;
  const sig = buf.subarray(0, 6).toString("ascii");
  if (sig !== "GIF89a" && sig !== "GIF87a") return false;

  // Case 1: Existing NETSCAPE2.0 or ANIMEXTS1.0 loop extension -> patch loopCount to 0x0000
  let idx = buf.indexOf(NETSCAPE_LOOP_PREFIX);
  let prefixLen = NETSCAPE_LOOP_PREFIX.length;
  if (idx === -1) {
    idx = buf.indexOf(ANIMEXTS_LOOP_PREFIX);
    prefixLen = ANIMEXTS_LOOP_PREFIX.length;
  }
  if (idx !== -1 && idx + prefixLen + 2 <= buf.length) {
    if (buf[idx + prefixLen] === 0x00 && buf[idx + prefixLen + 1] === 0x00) {
      return false; // Already infinite
    }
    const patched = Buffer.from(buf);
    patched[idx + prefixLen] = 0x00;
    patched[idx + prefixLen + 1] = 0x00;
    fs.writeFileSync(filePath, patched);
    return true;
  }

  // Case 2: Multi-frame GIF missing loop extension -> insert NETSCAPE2.0 block after GCT
  if (countGifGraphicControls(buf) < 2) return false;
  const packed = buf[10];
  const hasGct = (packed & 0x80) !== 0;
  const gctSize = hasGct ? 3 * (1 << ((packed & 0x07) + 1)) : 0;
  const insertAt = 13 + gctSize;
  if (insertAt > buf.length) return false;

  const head = Buffer.from(buf.subarray(0, insertAt));
  if (sig === "GIF87a") {
    head.write("GIF89a", 0, "ascii");
  }
  const patched = Buffer.concat([head, INFINITE_LOOP_BLOCK, buf.subarray(insertAt)]);
  fs.writeFileSync(filePath, patched);
  return true;
}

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

function inferMediaType(filenameOrUrl) {
  const raw = String(filenameOrUrl || "").trim();
  if (/^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(raw)) {
    return "youtube";
  }
  const clean = raw.split("?")[0].split("#")[0];
  const ext = path.extname(clean).toLowerCase();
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
  let rootDir = process.cwd();
  let outDir = "dist";
  let isBuild = false;

  const getArtworksJsonPath = () =>
    path.resolve(rootDir, "src", "data", "artworks.json");

  const readCatalog = () => {
    const artworksJsonPath = getArtworksJsonPath();
    if (!fs.existsSync(artworksJsonPath)) return [];
    const raw = fs.readFileSync(artworksJsonPath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  };

  const writeCatalog = (items) => {
    const artworksJsonPath = getArtworksJsonPath();
    fs.mkdirSync(path.dirname(artworksJsonPath), { recursive: true });
    fs.writeFileSync(artworksJsonPath, `${JSON.stringify(items, null, 2)}\n`, "utf8");
  };

  return {
    name: "dev-art-uploader",

    configResolved(config) {
      rootDir = config.root;
      outDir = config.build.outDir;
      isBuild = config.command === "build";
    },

    // Strip private artworks from artworks.json at build time so they never ship in the JS bundle
    load(id) {
      if (!isBuild) return null;
      const cleanId = id.split("?")[0];
      if (path.resolve(cleanId).toLowerCase() !== getArtworksJsonPath().toLowerCase()) {
        return null;
      }
      const publicOnly = readCatalog().filter((item) => !item.isPrivate);
      return JSON.stringify(publicOnly);
    },

    // Also remove copied public/art/<slug>/ folders for private artworks from dist/
    closeBundle() {
      if (!isBuild) return;
      const distArtRoot = path.resolve(rootDir, outDir, "art");
      if (!fs.existsSync(distArtRoot)) return;

      const privatePieces = readCatalog().filter((item) => item.isPrivate);
      for (const piece of privatePieces) {
        const pieceDir = path.resolve(distArtRoot, sanitizeSlug(piece.id));
        if (isPathInside(distArtRoot, pieceDir) && fs.existsSync(pieceDir)) {
          fs.rmSync(pieceDir, { recursive: true, force: true });
        }
      }
    },

    // Local dev-only endpoints for uploading, saving, reordering, toggling privacy, and deleting
    configureServer(server) {
      rootDir = server.config.root;
      const publicArtRoot = path.resolve(rootDir, "public", "art");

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

            ensureGifLoopsForever(targetFile);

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
              ...(body.isPrivate ? { isPrivate: true } : {}),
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
                type:
                  v.type === "video" || v.type === "image" || v.type === "youtube"
                    ? v.type
                    : inferMediaType(v.src),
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

          if (pathname === "/__dev-art/reorder" && req.method === "POST") {
            const body = await readJsonBody(req);
            if (!body || !Array.isArray(body.ids)) {
              return sendJson(res, 400, { error: "Expected { ids: string[] }." });
            }

            const catalog = readCatalog();
            const byId = new Map(catalog.map((item) => [item.id, item]));
            const reordered = [];
            const seen = new Set();

            for (const rawId of body.ids) {
              const id = String(rawId);
              if (byId.has(id) && !seen.has(id)) {
                reordered.push(byId.get(id));
                seen.add(id);
              }
            }
            // Append any items not included in ids so nothing is ever lost
            for (const item of catalog) {
              if (!seen.has(item.id)) {
                reordered.push(item);
              }
            }

            writeCatalog(reordered);
            return sendJson(res, 200, { ok: true, ids: reordered.map((i) => i.id) });
          }

          if (pathname === "/__dev-art/privacy" && req.method === "POST") {
            const body = await readJsonBody(req);
            const id = body?.id ? String(body.id) : "";
            const isPrivate = Boolean(body?.isPrivate);
            if (!id) {
              return sendJson(res, 400, { error: "Missing artwork id." });
            }

            const catalog = readCatalog();
            const idx = catalog.findIndex((item) => item.id === id);
            if (idx === -1) {
              return sendJson(res, 404, { error: "Artwork not found." });
            }

            const nextPiece = { ...catalog[idx] };
            if (isPrivate) {
              nextPiece.isPrivate = true;
            } else {
              delete nextPiece.isPrivate;
            }
            catalog[idx] = nextPiece;
            writeCatalog(catalog);

            return sendJson(res, 200, { ok: true, piece: nextPiece });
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
