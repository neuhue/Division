// Division Exporter — runs inside your Figma LIBRARY file.
// Finds every component and variant, exports SVG + PNG thumbnail,
// and sends only what changed to the Division bridge (bridge/server.mjs).

figma.showUI(__html__, { width: 320, height: 360 });

const THUMB_HEIGHT = 128;
// Files go to the bridge in parts of about this many characters, so a big
// library never hits the bridge's per-request size limit.
const CHUNK_CHARS = 8 * 1024 * 1024;
const STORE_KEY = "division:lastExport";
const TOKEN_KEY = "division:bridgeToken";
const DATA_KEY = "division:includeData";

// Components whose names start with "_" or "." are treated as private
// (a common design-system convention) and are skipped.
function isPrivate(name) {
  return name.startsWith("_") || name.startsWith(".");
}

// Small, fast string hash (FNV-1a) used to detect visual changes.
function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function slug(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "item";
}

function pageOf(node) {
  let n = node;
  while (n && n.type !== "PAGE") n = n.parent;
  return n ? n.name : "";
}

function variantProps(node) {
  // Variant names look like "Size=Large, State=Hover"
  const props = {};
  node.name.split(",").forEach((pair) => {
    const [k, v] = pair.split("=").map((s) => (s || "").trim());
    if (k && v !== undefined) props[k] = v;
  });
  return props;
}

async function collect() {
  await figma.loadAllPagesAsync();
  const nodes = figma.root.findAllWithCriteria({ types: ["COMPONENT"] });
  const items = [];
  for (const node of nodes) {
    const parentIsSet = node.parent && node.parent.type === "COMPONENT_SET";
    const setName = parentIsSet ? node.parent.name : null;
    const displayName = parentIsSet ? setName : node.name;
    if (isPrivate(displayName)) continue;
    items.push({
      node,
      id: node.id,
      key: node.key,
      name: displayName,
      set: setName,
      variant: parentIsSet ? variantProps(node) : null,
      page: pageOf(node),
    });
  }
  return items;
}

// What a manifest entry looks like apart from changedInVersion. If any of it
// differs from last time (new look, rename, move to another page, resize),
// the component counts as changed.
function entrySignature(c) {
  return hash(JSON.stringify([c.key, c.name, c.set, c.variant, c.page, c.svg, c.thumb, c.width, c.height, c.hash]));
}

// ---- Variables and styles (division-manifest@2 draft, behind a flag) ----
// Read-only data for later use in Cavalry; nothing applies it yet.

function plain(value) {
  return JSON.parse(JSON.stringify(value)); // Figma objects -> plain JSON
}

async function collectVariables() {
  const collections = (await figma.variables.getLocalVariableCollectionsAsync()).filter((c) => !c.hiddenFromPublishing);
  const visible = new Set(collections.map((c) => c.id));
  const variables = (await figma.variables.getLocalVariablesAsync())
    .filter((v) => visible.has(v.variableCollectionId) && !v.hiddenFromPublishing);
  return {
    collections: collections.map((c) => ({
      id: c.id, key: c.key, name: c.name, defaultModeId: c.defaultModeId,
      modes: c.modes.map((m) => ({ modeId: m.modeId, name: m.name })),
    })),
    variables: variables.map((v) => ({
      id: v.id, key: v.key, name: v.name, collectionId: v.variableCollectionId,
      resolvedType: v.resolvedType, description: v.description || "",
      scopes: plain(v.scopes || []), valuesByMode: plain(v.valuesByMode),
    })),
  };
}

function styleData(s) {
  const out = { id: s.id, key: s.key, name: s.name, type: s.type, description: s.description || "" };
  if (s.type === "PAINT") out.paints = plain(s.paints);
  if (s.type === "EFFECT") out.effects = plain(s.effects);
  if (s.type === "GRID") out.layoutGrids = plain(s.layoutGrids);
  if (s.type === "TEXT") {
    Object.assign(out, plain({
      fontName: s.fontName, fontSize: s.fontSize, letterSpacing: s.letterSpacing, lineHeight: s.lineHeight,
      paragraphSpacing: s.paragraphSpacing, textCase: s.textCase, textDecoration: s.textDecoration,
    }));
  }
  return out;
}

async function collectStyles() {
  const all = [].concat(
    await figma.getLocalPaintStylesAsync(),
    await figma.getLocalTextStylesAsync(),
    await figma.getLocalEffectStylesAsync(),
    await figma.getLocalGridStylesAsync(),
  );
  return all.filter((s) => !isPrivate(s.name)).map(styleData);
}

// Decides what an export run does, from what was sent last time
// (`previous`, kept in figma.clientStorage) and this run's entries.
// Pure, so it can be unit-tested in Node.
//
// The library version goes up by one only when something changed: a
// component looks different, was added, removed, renamed, moved or resized.
// With nothing changed nothing is sent, unless `force` ("Re-export
// everything") asks to re-send every file; even then the version stays put.
// `dataHash` stands for everything outside the components (variables and
// styles when that option is on; null when off), so a change there, or
// switching the option, also counts.
function planExport(previous, entries, force, dataHash) {
  const prev = previous || {};
  const prevVersion = prev.version || 0;
  const prevHashes = prev.hashes || {};
  const prevSigs = prev.sigs || null; // missing in state saved before M2
  const prevChangedIn = prev.changedIn || {};

  const sigs = {};
  const hashes = {};
  const changedIds = [];
  for (const e of entries) {
    sigs[e.id] = entrySignature(e);
    hashes[e.id] = e.hash;
    const looksDifferent = prevHashes[e.id] !== e.hash;
    const describedDifferently = prevSigs !== null && prevSigs[e.id] !== sigs[e.id];
    if (looksDifferent || describedDifferently) changedIds.push(e.id);
  }
  const removed = Object.keys(prevHashes).filter((id) => !(id in hashes));
  const data = dataHash || null;
  const dataChanged = (prev.dataHash || null) !== data;

  // State saved by an older exporter has no signatures, so a rename can't be
  // ruled out: bump once to record them.
  const changed = prevVersion === 0 || changedIds.length > 0 || removed.length > 0 || prevSigs === null || dataChanged;
  const version = changed ? prevVersion + 1 : prevVersion;

  const changedSet = new Set(changedIds);
  const changedIn = {};
  for (const e of entries) {
    changedIn[e.id] = changedSet.has(e.id) ? version : prevChangedIn[e.id] || version;
  }
  return {
    version,
    changed,
    changedIds,
    removed,
    send: changed || Boolean(force),
    // Without old signatures we can't tell whether a file moved, so the
    // first run after upgrading re-sends every file once.
    sendFilesFor: force || prevSigs === null ? entries.map((e) => e.id) : changedIds,
    dataChanged,
    state: { version, hashes, sigs, changedIn, dataHash: data },
  };
}

// Splits files into parts of at most maxChars of data each (a single file
// bigger than that gets a part of its own). Order is kept. Pure; tested in Node.
function chunkFiles(files, maxChars) {
  const parts = [];
  let part = [];
  let size = 0;
  for (const f of files) {
    const n = f.data.length + f.path.length;
    if (part.length && size + n > maxChars) {
      parts.push(part);
      part = [];
      size = 0;
    }
    part.push(f);
    size += n;
  }
  if (part.length) parts.push(part);
  return parts;
}

// Set by the UI's Cancel button; checked between components.
let cancelRequested = false;
function stopIfCancelled() {
  if (cancelRequested) {
    const e = new Error("Cancelled");
    e.cancelled = true;
    throw e;
  }
}

async function runExport(force, includeData) {
  cancelRequested = false;
  figma.ui.postMessage({ type: "progress", phase: "collect", done: 0, total: 0 });
  const items = await collect();
  const previous = (await figma.clientStorage.getAsync(STORE_KEY)) || { version: 0, hashes: {} };
  const entries = [];
  const svgs = {};

  // 1. Export every SVG to see what changed.
  for (let i = 0; i < items.length; i++) {
    stopIfCancelled();
    const it = items[i];
    figma.ui.postMessage({ type: "progress", phase: "check", done: i, total: items.length });
    const svg = await it.node.exportAsync({ format: "SVG_STRING", svgOutlineText: false, svgIdAttribute: true });
    const base = `${slug(it.page)}/${slug(it.name)}${it.set ? "--" + slug(it.node.name) : ""}-${it.id.replace(/[:;]/g, "_")}`;
    svgs[it.id] = svg;
    entries.push({
      id: it.id,
      key: it.key,
      name: it.name,
      set: it.set,
      variant: it.variant,
      page: it.page,
      svg: `assets/${base}.svg`,
      thumb: `assets/${base}.png`,
      width: Math.round(it.node.width),
      height: Math.round(it.node.height),
      hash: hash(svg),
    });
  }

  let extra = null;
  if (includeData) {
    figma.ui.postMessage({ type: "progress", phase: "data", done: 0, total: 0 });
    extra = { variables: await collectVariables(), styles: await collectStyles() };
  }

  stopIfCancelled();
  const plan = planExport(previous, entries, force, extra ? hash(JSON.stringify(extra)) : null);
  if (!plan.send) {
    figma.ui.postMessage({ type: "up-to-date", version: plan.version, count: entries.length });
    return null;
  }

  // 2. Thumbnails only for the components whose files are sent.
  const nodes = {};
  items.forEach((it) => (nodes[it.id] = it.node));
  const byId = {};
  entries.forEach((e) => (byId[e.id] = e));
  const files = [];
  for (let i = 0; i < plan.sendFilesFor.length; i++) {
    stopIfCancelled();
    const id = plan.sendFilesFor[i];
    figma.ui.postMessage({ type: "progress", phase: "thumbs", done: i, total: plan.sendFilesFor.length });
    const png = await nodes[id].exportAsync({ format: "PNG", constraint: { type: "HEIGHT", value: THUMB_HEIGHT } });
    files.push({ path: byId[id].svg, encoding: "utf8", data: svgs[id] });
    files.push({ path: byId[id].thumb, encoding: "base64", data: figma.base64Encode(png) });
  }

  const components = entries.map((e) => Object.assign({}, e, { changedInVersion: plan.state.changedIn[e.id] }));
  const manifest = {
    format: extra ? "division-manifest@2" : "division-manifest@1",
    library: figma.root.name,
    version: plan.version,
    exportedAt: new Date().toISOString(),
    count: components.length,
    components,
  };
  if (extra) Object.assign(manifest, extra);

  figma.ui.postMessage({
    type: "send",
    manifest,
    parts: chunkFiles(files, CHUNK_CHARS),
    changed: plan.changedIds.length,
    removed: plan.removed.length,
    bumped: plan.changed,
  });
  return plan.state;
}

let pending = null;

figma.ui.onmessage = async (msg) => {
  if (msg.type === "export") {
    try {
      pending = await runExport(Boolean(msg.force), Boolean(msg.includeData));
    } catch (e) {
      if (e && e.cancelled) figma.ui.postMessage({ type: "cancelled" });
      else figma.ui.postMessage({ type: "error", message: String(e) });
    }
  }
  if (msg.type === "cancel") {
    cancelRequested = true;
    pending = null; // never remember an export that didn't finish
  }
  if (msg.type === "sent" && pending) {
    // Only remember hashes once the bridge confirmed it wrote the files.
    await figma.clientStorage.setAsync(STORE_KEY, pending);
    pending = null;
  }
  if (msg.type === "get-token") {
    figma.ui.postMessage({
      type: "token",
      token: (await figma.clientStorage.getAsync(TOKEN_KEY)) || "",
      includeData: Boolean(await figma.clientStorage.getAsync(DATA_KEY)),
    });
  }
  if (msg.type === "set-token") await figma.clientStorage.setAsync(TOKEN_KEY, String(msg.token || ""));
  if (msg.type === "set-include-data") await figma.clientStorage.setAsync(DATA_KEY, Boolean(msg.value));
  if (msg.type === "close") figma.closePlugin();
};
