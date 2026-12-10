#!/usr/bin/env node
// Writes a made-up library of many components into a cache folder, for
// timing the panel on a big library (M4 performance pass, #59). Nothing it
// writes is committed: point it at a temp folder.
//
//   node scripts/make-big-library.mjs <cache folder> [--count 1000]
//
// Then install the panel against it:
//   scripts/install-panel.sh --cache <cache folder>
// and run scripts/install-panel.sh again afterwards to go back to your own cache.
//
// The mix is like a real design system: about half the components are
// variants of sets (Size x State), a quarter are icons named "Icon / Name"
// (one card per folder), and the rest stand alone, over six pages. Every
// component gets its own SVG and PNG file, copied from the basic fixture.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGES = ["Buttons", "Inputs", "Navigation", "Feedback", "Data", "Icons"];
const SIZES = ["Small", "Medium", "Large"];
const STATES = ["Default", "Hover", "Pressed", "Disabled"];

function hash8(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Pure: the manifest's components, `count` of them.
export function bigComponents(count) {
  const out = [];
  let n = 0;
  const add = (c) => {
    if (out.length >= count) return;
    n++;
    const id = `${n}:1`;
    const file = `assets/${slug(c.page)}/${slug(c.name)}${c.variant ? "--" + slug(Object.values(c.variant).join("-")) : ""}-${n}_1`;
    out.push({
      id, key: `big-key-${n}`, name: c.name, set: c.set || null, variant: c.variant || null, page: c.page,
      svg: file + ".svg", thumb: file + ".png", width: c.width, height: c.height,
      hash: hash8(id + c.name), changedInVersion: 1,
    });
  };
  let set = 0, icon = 0, single = 0;
  while (out.length < count) {
    // 12 variants of a set, 6 icons, 6 singles per round: about 50/25/25.
    set++;
    const page = PAGES[set % (PAGES.length - 1)];
    for (const Size of SIZES) for (const State of STATES) {
      add({ name: `Control ${set}`, set: `Control ${set}`, variant: { Size, State }, page, width: 132, height: 44 });
    }
    for (let i = 0; i < 6; i++) add({ name: `Icon / Glyph ${++icon}`, page: "Icons", width: 24, height: 24 });
    for (let i = 0; i < 6; i++) add({ name: `Card ${++single}`, page: PAGES[single % (PAGES.length - 1)], width: 320, height: 180 });
  }
  return out;
}

async function main(argv) {
  const dir = argv.find((a) => !a.startsWith("--"));
  const at = argv.indexOf("--count");
  const count = at === -1 ? 1000 : parseInt(argv[at + 1], 10);
  if (!dir || !(count > 0)) {
    console.error("usage: node scripts/make-big-library.mjs <cache folder> [--count 1000]");
    process.exit(2);
  }
  const fixture = path.join(repo, "fixtures", "library-basic");
  const sample = JSON.parse(await readFile(path.join(fixture, "manifest.json"), "utf8")).components[0];
  const svg = await readFile(path.join(fixture, sample.svg));
  const png = await readFile(path.join(fixture, sample.thumb));
  const components = bigComponents(count);
  for (const c of components) {
    await mkdir(path.join(dir, path.dirname(c.svg)), { recursive: true });
    await writeFile(path.join(dir, c.svg), svg);
    await writeFile(path.join(dir, c.thumb), png);
  }
  const manifest = {
    format: "division-manifest@1", library: `Big test library (${count})`, version: 1,
    exportedAt: new Date().toISOString(), count: components.length, components,
  };
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`Wrote ${components.length} components to ${path.resolve(dir)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
