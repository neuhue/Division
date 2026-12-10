// Issue #67: clipped frames place as one group, and multi-line text keeps Figma's lines.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const p = loadPanel();

test("markClips moves a clip path's shapes to just after the clipped group and drops the clip-path", () => {
  const svg = '<g id="Row"><g id="Speaker" clip-path="url(#clip0_70_21)"><text id="Name">A</text></g><text id="Message">B</text></g>' +
    '<defs><clipPath id="clip0_70_21"><rect width="480" height="24" fill="white" transform="translate(17 57)"/></clipPath></defs>';
  assert.equal(p.markClips(svg),
    '<g id="Row"><g id="Speaker [clipped c0]"><text id="Name">A</text></g>' +
    '<rect width="480" height="24" transform="translate(17 57)" fill="white" id="Clip [c0]"/>' +
    '<text id="Message">B</text></g><defs></defs>');
});

test("markClips handles nested clipped groups, unnamed groups and clipped shapes", () => {
  const svg = '<g clip-path="url(#a)"><g id="In" clip-path="url(#b)"><path d="X"/></g><path d="Y"/></g>' +
    '<path id="P" clip-path="url(#b)" d="Z"/>' +
    '<clipPath id="a"><rect x="96" width="384" height="116" rx="12" fill="white"/></clipPath>' +
    '<clipPath id="b"><circle r="3"/></clipPath>';
  assert.equal(p.markClips(svg),
    '<g id="Group [clipped c0]"><g id="In [clipped c1]"><path d="X"/></g>' +
    '<circle r="3" fill="white" id="Clip [c1]"/><path d="Y"/></g>' +
    '<rect x="96" width="384" height="116" rx="12" fill="white" id="Clip [c0]"/>' +
    '<path id="P [clipped c1]" d="Z"/><circle r="3" fill="white" id="Clip [c1]"/>');
});

test("markClips leaves clip paths it can't redraw alone", () => {
  const svgs = [
    '<g clip-path="url(#u)"><path/></g><clipPath id="u" clipPathUnits="objectBoundingBox"><rect width="1" height="1"/></clipPath>',
    '<g clip-path="url(#t)"><path/></g><clipPath id="t"><text>A</text></clipPath>',
    '<g clip-path="url(#missing)"><path/></g>',
  ];
  for (const svg of svgs) assert.equal(p.markClips(svg), svg);
});

test("applyMasks connects clip shapes to their layers' Masks and names them Clip", () => {
  const names = { g: "Speaker [clipped c0]", c: "Clip [c0]", r: "Stroke [masked m0]", m: "Mask [m0]" };
  const renames = {};
  const connects = [];
  const q = loadPanel();
  q.api.getNiceName = (id) => names[id];
  q.api.rename = (id, n) => { renames[id] = n; };
  q.api.connect = (...a) => connects.push(a);
  q.applyMasks(["g", "c", "r", "m"]);
  assert.deepEqual(renames, { g: "Speaker", c: "Clip", r: "Stroke", m: "Mask" });
  assert.equal(JSON.stringify(connects), JSON.stringify([["c", "id", "g", "masks"], ["m", "id", "r", "masks"]]));
});

test("markLineHeights marks Figma's line distance on multi-line text only", () => {
  const svg = '<text id="Message" font-size="16"><tspan x="0" y="53.344">One </tspan><tspan x="0" y="77.344">two</tspan></text>' +
    '<text font-size="16"><tspan x="0" y="10">A</tspan><tspan x="0" y="30.5">B</tspan></text>' +
    '<text id="Single"><tspan x="0" y="10">C</tspan></text>';
  assert.equal(p.markLineHeights(svg),
    '<text id="Message [lh24]" font-size="16"><tspan x="0" y="53.344">One </tspan><tspan x="0" y="77.344">two</tspan></text>' +
    '<text id="Text [lh20.5]" font-size="16"><tspan x="0" y="10">A</tspan><tspan x="0" y="30.5">B</tspan></text>' +
    '<text id="Single"><tspan x="0" y="10">C</tspan></text>');
});

test("a line mark survives the weight mark, and both come off in order", () => {
  const svg = p.markTextStyles(p.markLineHeights(
    '<text id="Message" font-weight="500"><tspan y="10">A</tspan><tspan y="34">B</tspan></text>'));
  assert.match(svg, /id="Message \[lh24\] \[w500\]"/);
});

test("applyLineHeights sets Line Spacing to Figma's distance less the font's own", () => {
  const q = loadPanel();
  const layer = { name: "Message [lh24]", text: "One \ntwo", lineSpacing: 0 };
  q.api.getNiceName = () => layer.name;
  q.api.rename = (id, n) => { layer.name = n; };
  q.api.getLayerType = () => "textShape";
  q.api.get = (id, attr) => (attr === "text" ? { text: layer.text, overrides: [] } : layer[attr]);
  q.api.set = (id, v) => {
    if ("text.text" in v) layer.text = v["text.text"];
    if ("lineSpacing" in v) layer.lineSpacing = v.lineSpacing;
  };
  // A font whose lines are 21 apart: one line of H is 10.688 high, two are 31.688.
  q.api.getBoundingBox = () => ({ height: 10.688 + 21 * (layer.text.split("\n").length - 1) });
  q.applyLineHeights(["t"]);
  assert.equal(layer.name, "Message");
  assert.equal(layer.text, "One \ntwo");
  assert.equal(layer.lineSpacing, 3);
});
