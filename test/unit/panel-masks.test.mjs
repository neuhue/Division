// Issue #66: Figma's inside strokes (a ring cut by a white <mask>) keep their width.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const p = loadPanel();

// What Figma exports for a filled shape with an inside stroke.
const INSIDE = '<mask id="path-1-inside-1_43_159" fill="white">\n<path d="SHAPE"/>\n</mask>\n' +
  '<path d="SHAPE" fill="#DF563B"/>\n' +
  '<path d="RING" fill="#0B1012" mask="url(#path-1-inside-1_43_159)"/>';

test("markMasks moves a white mask's shape to just after the layer it cuts, and names both", () => {
  assert.equal(p.markMasks(INSIDE),
    '<mask id="path-1-inside-1_43_159" fill="white"></mask>\n' +
    '<path d="SHAPE" fill="#DF563B"/>\n' +
    '<path d="RING" fill="#0B1012" mask="url(#path-1-inside-1_43_159)" id="Stroke [masked m0]"/>' +
    '<path d="SHAPE" fill="white" id="Mask [m0]"/>');
});

test("markMasks keeps an existing id as the name and numbers each mask", () => {
  const svg = '<mask id="a" fill="white"><rect width="4" height="4"/><circle r="1"/></mask>' +
    '<mask id="b"><circle id="c" r="2" fill="#FFFFFF"/></mask>' +
    '<rect id="Box" mask="url(#a)" width="5" height="5"/><path mask="url(#b)" d="X" />';
  assert.equal(p.markMasks(svg),
    '<mask id="a" fill="white"></mask><mask id="b"></mask>' +
    '<rect mask="url(#a)" width="5" height="5" id="Box [masked m0]"/>' +
    '<rect width="4" height="4" fill="white" id="Mask [m0]"/><circle r="1" fill="white" id="Mask [m0]"/>' +
    '<path mask="url(#b)" d="X" id="Stroke [masked m1]"/><circle r="2" fill="white" id="Mask [m1]"/>');
});

test("markMasks leaves masks it can't redraw alone", () => {
  const svgs = [
    // Outside stroke: a white area with the shape cut out in black.
    '<mask id="o" fill="black"><rect fill="white" width="9" height="9"/><path d="M0 0Z"/></mask><path mask="url(#o)"/>',
    '<mask id="g"><g><rect fill="white"/></g></mask><path mask="url(#g)"/>',
    '<mask id="t" fill="white"><rect transform="rotate(4)"/></mask><path mask="url(#t)"/>',
    '<mask id="e"></mask><path mask="url(#e)"/>',
    // A masked group: there is no "just after" to put the shape.
    '<mask id="w" fill="white"><rect/></mask><g mask="url(#w)"><path d="X"/></g>',
  ];
  for (const svg of svgs) assert.equal(p.markMasks(svg), svg);
});

test("applyMasks connects each mask shape to its layer's Masks and renames them", () => {
  const names = { s1: "Mask [m0]", s2: "Mask [m0]", r1: "Stroke [masked m0]", r2: "Box [masked m7]", x: "Icon" };
  const renames = {};
  const connects = [];
  const q = loadPanel();
  q.api.getNiceName = (id) => names[id];
  q.api.rename = (id, n) => { renames[id] = n; };
  q.api.connect = (...a) => connects.push(a);
  q.applyMasks(["r1", "s1", "s2", "r2", "x"]);
  assert.deepEqual(renames, { r1: "Stroke", s1: "Mask", s2: "Mask", r2: "Box" });
  assert.equal(JSON.stringify(connects), JSON.stringify([["s1", "id", "r1", "masks"], ["s2", "id", "r1", "masks"]]));
});

test("applyMasks hides a mask shape it could not connect", () => {
  const q = loadPanel();
  const sets = [];
  q.api.getNiceName = (id) => ({ s: "Mask [m0]", r: "Stroke [masked m0]" })[id];
  q.api.rename = () => {};
  q.api.connect = () => { throw new Error("no masks attribute"); };
  q.api.set = (id, v) => sets.push([id, v]);
  q.applyMasks(["r", "s"]);
  assert.equal(JSON.stringify(sets), JSON.stringify([["s", { hidden: true }]]));
});
