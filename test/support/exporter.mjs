// Loads figma-plugin/code.js in Node with a stand-in `figma` object, so its
// pure helpers (hash, slug, variantProps, isPrivate) can be tested and used to
// check that fixtures look exactly like real exporter output.
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../../figma-plugin/code.js", import.meta.url), "utf8");

export function loadExporter() {
  const figma = { showUI() {}, ui: { postMessage() {}, onmessage: null } };
  const context = { figma, __html__: "", console };
  vm.runInNewContext(src, context);
  return context;
}

// The asset path the exporter builds for a component (see runExport in code.js).
export function assetBase(ex, { page, name, set, nodeName, id }) {
  return `${ex.slug(page)}/${ex.slug(name)}${set ? "--" + ex.slug(nodeName) : ""}-${id.replace(/[:;]/g, "_")}`;
}
