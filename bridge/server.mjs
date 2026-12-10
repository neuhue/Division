// Division bridge — receives exports from the Figma plugin and writes them
// to the local cache that the Cavalry panel reads.
//
// Run:   node bridge/server.mjs
// Cache: <project>/cache  (override with DIVISION_CACHE=/some/path)
// Token: created on first run, printed at start; see bridge/token.mjs
//
// Who may write: only requests that carry this install's token in the
// X-Division-Token header, and that come from the Figma plugin (whose
// iframe has the origin "null") or from a non-browser tool (no Origin).
//
// No dependencies; needs Node 18+. Tests import createBridge() from here.

import http from "node:http";
import { timingSafeEqual, randomBytes } from "node:crypto";
import { mkdir, writeFile, rename, realpath, readFile, unlink, rm, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validateManifest, SCHEMAS } from "./validate.mjs";
import { defaultTokenFile, loadOrCreateToken } from "./token.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_CACHE = path.join(here, "..", "cache");
export const DEFAULT_MAX_BYTES = 300 * 1024 * 1024;

export const TOKEN_HEADER = "x-division-token";

function send(res, code, body, extra = {}) {
  res.writeHead(code, {
    "Content-Type": "application/json",
    // The Figma plugin UI runs in an iframe whose origin is "null". No other
    // web origin is allowed to read responses.
    "Access-Control-Allow-Origin": "null",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Division-Token",
    "Vary": "Origin",
    ...extra,
  });
  res.end(JSON.stringify(body));
}

// No Origin header: curl, scripts/load-fixture.mjs, tests. "null": the Figma
// plugin iframe. Anything else is a web page and is refused.
function originAllowed(req) {
  const origin = req.headers.origin;
  return origin === undefined || origin === "null";
}

function tokenMatches(req, token) {
  const given = req.headers[TOKEN_HEADER];
  if (typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

function megabytes(n) {
  return `${Math.round(n / (1024 * 1024))} MB`;
}

// Keep every write inside the cache folder. `cache` must be absolute.
// `p` is the path module: the system's own, or path.win32 / path.posix so
// tests on one system can check the other's separators and drive letters.
export function safeJoin(cache, rel, p = path) {
  if (typeof rel !== "string" || rel === "") throw new Error(`Refusing empty path`);
  const full = p.resolve(cache, rel);
  if (!full.startsWith(cache + p.sep)) throw new Error(`Refusing path outside cache: ${rel}`);
  return full;
}

// safeJoin checks the path as text. A symlink inside the cache could still
// point outside it, so before writing we resolve the deepest folder that
// already exists and check that it, too, is inside the (resolved) cache.
async function assertRealInside(cache, file) {
  const realCache = await realpath(cache);
  let dir = path.dirname(file);
  for (;;) {
    try {
      const real = await realpath(dir);
      if (real !== realCache && !real.startsWith(realCache + path.sep)) {
        throw new Error(`Refusing path that leaves the cache through a link: ${path.relative(cache, file)}`);
      }
      return;
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      dir = path.dirname(dir);
    }
  }
}

async function writeAtomic(cache, file, data, encoding) {
  await assertRealInside(cache, file);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  await writeFile(tmp, data, encoding === "base64" ? undefined : "utf8");
  await rename(tmp, file);
}

// The asset files a manifest names (svg + thumb of every component).
function assetsOf(manifest) {
  const out = new Set();
  for (const c of (manifest && Array.isArray(manifest.components) ? manifest.components : [])) {
    for (const p of [c && c.svg, c && c.thumb]) {
      if (typeof p === "string" && p.startsWith("assets/")) out.add(p);
    }
  }
  return out;
}

async function readCurrentManifest(cache) {
  try {
    return JSON.parse(await readFile(path.join(cache, "manifest.json"), "utf8"));
  } catch {
    return null; // first export, or an unreadable file: nothing to clean up
  }
}

// After a rename or delete in Figma, the files the previous manifest named
// but the new one doesn't are orphans. Remove exactly those: never anything
// else in assets/, and only inside the cache. Placed layers are copies made
// from a temp file at placement, so they don't depend on these files.
// A path that can't be removed safely is skipped and reported; by then the
// new manifest is already live, so the export itself still succeeded.
async function removeOrphans(cache, before, after, warnings) {
  const keep = assetsOf(after);
  let removed = 0;
  for (const rel of assetsOf(before)) {
    if (keep.has(rel)) continue;
    let full;
    try {
      full = safeJoin(cache, rel);
      await assertRealInside(cache, full);
      await unlink(full);
      removed++;
    } catch (e) {
      if (e.code !== "ENOENT") warnings.push(`Left ${rel} in place: ${e.message}`);
    }
  }
  return removed;
}

function checkManifest(manifest) {
  if (!manifest || !SCHEMAS[manifest.format]) throw new Error("Unknown manifest format");
  const problems = validateManifest(manifest);
  if (problems.length) {
    const shown = problems.slice(0, 10).join("; ");
    const more = problems.length > 10 ? ` (and ${problems.length - 10} more)` : "";
    throw new Error(`Manifest doesn't match ${SCHEMAS[manifest.format].file}: ${shown}${more}`);
  }
}

// Keep each version's manifest for history, then swap in the current one,
// so the Cavalry panel never reads a half-written library. Orphans go last,
// once nothing the panel can read points at them.
async function commitManifest(cache, manifest, warnings) {
  const before = await readCurrentManifest(cache);
  const json = JSON.stringify(manifest, null, 2);
  await writeAtomic(cache, safeJoin(cache, `history/manifest-v${manifest.version}.json`), json);
  await writeAtomic(cache, safeJoin(cache, "manifest.json"), json);
  return removeOrphans(cache, before, manifest, warnings);
}

export async function handleExport(cache, body) {
  const { manifest, files } = body || {};
  checkManifest(manifest);

  // Check every path before writing anything, so a bad request writes nothing.
  const planned = (files || []).map((f) => ({ ...f, target: safeJoin(cache, f.path) }));

  await mkdir(cache, { recursive: true });
  for (const f of planned) {
    const data = f.encoding === "base64" ? Buffer.from(f.data, "base64") : f.data;
    await writeAtomic(cache, f.target, data, f.encoding);
  }
  const warnings = [];
  const removed = await commitManifest(cache, manifest, warnings);
  const result = { ok: true, version: manifest.version, written: planned.length, removed };
  if (warnings.length) result.warnings = warnings;
  return result;
}

// ---- Batches: big libraries in several requests -------------------------
//
//   POST /export/batch               {}            -> { batch }
//   POST /export/batch/<id>/files    { files }     -> { ok, received }   (repeat)
//   POST /export/batch/<id>/commit   { manifest }  -> same as POST /export
//   POST /export/batch/<id>/cancel   {}            -> { ok, cancelled }
//
// Files wait in <cache>/.staging/<id>/ and move into assets/ only on commit,
// so a cancelled or abandoned export changes nothing the panel reads.
export const STAGING = ".staging";
const STALE_MS = 60 * 60 * 1000; // a batch untouched for an hour is abandoned

export function createBatches(cache) {
  const batches = new Map(); // id -> { dir, files: Map(rel -> staged path), touched }
  const stagingRoot = () => safeJoin(cache, STAGING);

  async function sweep() {
    const now = Date.now();
    for (const [id, b] of batches) {
      if (now - b.touched > STALE_MS) await cancel(id);
    }
    // Leftovers from before a bridge restart.
    let names = [];
    try { names = await readdir(stagingRoot()); } catch { return; }
    for (const name of names) {
      if (batches.has(name)) continue;
      const dir = safeJoin(cache, `${STAGING}/${name}`);
      try {
        if (now - (await stat(dir)).mtimeMs > STALE_MS) await rm(dir, { recursive: true, force: true });
      } catch { /* already gone */ }
    }
  }

  function get(id) {
    const b = batches.get(id);
    if (!b) {
      const e = new Error("This export batch isn't open any more (cancelled, finished, or the bridge restarted). Export again.");
      e.status = 404;
      throw e;
    }
    b.touched = Date.now();
    return b;
  }

  async function start() {
    await sweep();
    const id = randomBytes(8).toString("hex");
    const dir = safeJoin(cache, `${STAGING}/${id}`);
    await mkdir(cache, { recursive: true });
    await assertRealInside(cache, dir);
    await mkdir(dir, { recursive: true });
    batches.set(id, { dir, files: new Map(), touched: Date.now() });
    return { batch: id };
  }

  async function addFiles(id, body) {
    const b = get(id);
    const files = (body && body.files) || [];
    if (!Array.isArray(files)) throw new Error("files must be a list");
    // Check every path (final and staged) before writing anything.
    const planned = files.map((f) => {
      safeJoin(cache, f.path); // where it will end up must be inside the cache
      return { ...f, staged: safeJoin(b.dir, f.path) };
    });
    for (const f of planned) {
      const data = f.encoding === "base64" ? Buffer.from(f.data, "base64") : f.data;
      await writeAtomic(cache, f.staged, data, f.encoding);
      b.files.set(f.path, f.staged);
    }
    return { ok: true, received: planned.length };
  }

  async function commit(id, body) {
    const b = get(id);
    const manifest = body && body.manifest;
    checkManifest(manifest);
    for (const [rel, staged] of b.files) {
      const target = safeJoin(cache, rel);
      await assertRealInside(cache, target);
      await mkdir(path.dirname(target), { recursive: true });
      await rename(staged, target);
    }
    const warnings = [];
    const removed = await commitManifest(cache, manifest, warnings);
    const written = b.files.size;
    await cancel(id);
    const result = { ok: true, version: manifest.version, written, removed };
    if (warnings.length) result.warnings = warnings;
    return result;
  }

  async function cancel(id) {
    const b = batches.get(id);
    batches.delete(id);
    if (b) await rm(b.dir, { recursive: true, force: true });
    return { ok: true, cancelled: Boolean(b) };
  }

  return { start, addFiles, commit, cancel, get size() { return batches.size; } };
}

const BATCH_ROUTE = /^\/export\/batch(?:\/([0-9a-f]{16})\/(files|commit|cancel))?$/;

export function createBridge({ cache = DEFAULT_CACHE, maxBytes = DEFAULT_MAX_BYTES, token, log = console } = {}) {
  if (typeof token !== "string" || token.length < 16) throw new Error("createBridge needs a token of 16+ characters");
  cache = path.resolve(cache);
  const tooBig = { error: `Export is larger than the bridge's ${megabytes(maxBytes)} limit` };
  const batches = createBatches(cache);

  function logResult(result) {
    log.log(`[division] v${result.version}: wrote ${result.written} files, removed ${result.removed} old ones`);
    for (const w of result.warnings || []) log.error("[division]", w);
  }

  // Reads a JSON body (up to maxBytes), runs `work` on it and answers.
  function withBody(req, res, work) {
    // Refuse early when the size is announced up front (the plugin's fetch does).
    const declared = Number(req.headers["content-length"]);
    if (declared > maxBytes) {
      send(res, 413, tooBig, { Connection: "close" });
      req.resume(); // let the socket close cleanly without buffering the body
      return;
    }
    let size = 0;
    let rejected = false;
    const chunks = [];
    req.on("data", (c) => {
      if (rejected) return;
      size += c.length;
      if (size > maxBytes) {
        rejected = true;
        chunks.length = 0;
        send(res, 413, tooBig, { Connection: "close" });
        return;
      }
      chunks.push(c);
    });
    req.on("end", async () => {
      if (rejected) return;
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        send(res, 200, await work(text ? JSON.parse(text) : {}));
      } catch (e) {
        log.error("[division]", e.message);
        send(res, e.status || 400, { error: e.message });
      }
    });
  }

  const server = http.createServer((req, res) => {
    if (!originAllowed(req)) return send(res, 403, { error: "Only the Division Exporter may use the bridge" });
    if (req.method === "OPTIONS") return send(res, 204, {});
    if (req.method === "GET" && req.url === "/health") {
      // The cache path names your home folder, so only show it to tools that
      // aren't browsers. tokenOk lets the plugin check its token.
      const body = { ok: true, tokenOk: tokenMatches(req, token) };
      if (req.headers.origin === undefined) body.cache = cache;
      return send(res, 200, body);
    }
    const batchRoute = BATCH_ROUTE.exec(req.url);
    if (req.method !== "POST" || (req.url !== "/export" && !batchRoute)) return send(res, 404, { error: "Not found" });
    if (!tokenMatches(req, token)) {
      return send(res, 401, { error: "Missing or wrong bridge token. Paste the token the bridge printed into the Division Exporter." });
    }

    if (req.url === "/export") {
      return withBody(req, res, async (body) => {
        const result = await handleExport(cache, body);
        logResult(result);
        return result;
      });
    }
    const [, id, action] = batchRoute;
    if (!id) return withBody(req, res, () => batches.start());
    if (action === "files") return withBody(req, res, (body) => batches.addFiles(id, body));
    if (action === "cancel") return withBody(req, res, () => batches.cancel(id));
    return withBody(req, res, async (body) => {
      const result = await batches.commit(id, body);
      logResult(result);
      return result;
    });
  });
  server.cache = cache;
  return server;
}

// Start listening only when run directly (`node bridge/server.mjs`), not when imported by tests.
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const port = Number(process.env.DIVISION_PORT || 7777);
  const tokenFile = defaultTokenFile();
  const { token, created } = process.env.DIVISION_TOKEN
    ? { token: process.env.DIVISION_TOKEN, created: false }
    : await loadOrCreateToken(tokenFile);
  const maxBytes = Number(process.env.DIVISION_MAX_BYTES) || DEFAULT_MAX_BYTES;
  const bridge = createBridge({ cache: process.env.DIVISION_CACHE || DEFAULT_CACHE, token, maxBytes });
  bridge.listen(port, "127.0.0.1", () => {
    console.log(`[division] bridge listening on http://localhost:${port}`);
    console.log(`[division] cache folder: ${bridge.cache}`);
    console.log(`[division] token: ${token}`);
    if (created) console.log(`[division] new token saved in ${tokenFile}. Paste it into the Division Exporter in Figma once.`);
  });
}
