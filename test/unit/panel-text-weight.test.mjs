// Issue #65: Figma's text weight (Medium, Bold…) survives placement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const p = loadPanel();

test("textStyleOf reads font-weight and font-style from attributes or style", () => {
  assert.deepEqual({ ...p.textStyleOf(' id="L" font-weight="500"') }, { weight: 500, italic: false });
  assert.deepEqual({ ...p.textStyleOf(' style="font-weight: bold; font-style: italic"') }, { weight: 700, italic: true });
  assert.deepEqual({ ...p.textStyleOf(' font-size="16"') }, { weight: 400, italic: false });
  assert.deepEqual({ ...p.textStyleOf(' font-weight="normal"') }, { weight: 400, italic: false });
});

test("markTextStyles marks weighted or italic text on its id, and leaves Regular alone", () => {
  const svg = '<text id="Label" font-weight="500"><tspan>A</tspan></text>' +
    '<text font-weight="700" font-style="italic"><tspan>B</tspan></text>' +
    '<text id="Plain" font-weight="400"><tspan>C</tspan></text>';
  assert.equal(p.markTextStyles(svg),
    '<text id="Label [w500]" font-weight="500"><tspan>A</tspan></text>' +
    '<text id="Text [w700i]" font-weight="700" font-style="italic"><tspan>B</tspan></text>' +
    '<text id="Plain" font-weight="400"><tspan>C</tspan></text>');
});

test("pickStyle chooses the font's closest style, italic when asked", () => {
  assert.equal(p.pickStyle(["Regular", "Medium"], 500, false), "Medium");
  assert.equal(p.pickStyle(["Regular", "Medium"], 700, false), "Medium");
  assert.equal(p.pickStyle(["Regular", "Bold"], 500, false), "Regular"); // 500 is nearer Regular (400) than Bold (700)
  assert.equal(p.pickStyle(["Regular", "SemiBold", "Bold", "Bold Italic"], 600, false), "SemiBold");
  assert.equal(p.pickStyle(["Regular", "Italic", "Bold", "Bold Italic"], 700, true), "Bold Italic");
  assert.equal(p.pickStyle(["Light", "ExtraLight", "Thin"], 200, false), "ExtraLight");
  assert.equal(p.pickStyle([], 500, false), null);
});

test("applyTextStyles renames marked layers back and sets the closest style", () => {
  const names = { t1: "Label [w500]", g1: "Group [w500]", t2: "Plain" };
  const types = { t1: "textShape", g1: "group", t2: "textShape" };
  const sets = [];
  const q = loadPanel();
  q.api.getNiceName = (id) => names[id];
  q.api.getLayerType = (id) => types[id];
  q.api.rename = (id, n) => { names[id] = n; };
  q.api.get = () => ({ font: "Atkinson Hyperlegible Next", style: "Regular" });
  q.api.set = (id, v) => sets.push([id, v]);
  q.cavalry.getFontStyles = () => ["Medium", "Regular"];
  q.applyTextStyles(["t1", "g1", "t2"]);
  assert.deepEqual(names, { t1: "Label", g1: "Group", t2: "Plain" });
  assert.deepEqual(JSON.parse(JSON.stringify(sets)), [["t1", { font: { font: "Atkinson Hyperlegible Next", style: "Medium" } }]]);
});

test("a missing font leaves the text as imported", () => {
  const q = loadPanel();
  q.api.getNiceName = () => "Label [w500]";
  q.api.getLayerType = () => "textShape";
  q.api.rename = () => {};
  q.api.get = () => ({ font: "Not Installed", style: "Regular" });
  let set = false;
  q.api.set = () => { set = true; };
  q.cavalry.getFontStyles = () => [];
  q.applyTextStyles(["t1"]);
  assert.equal(set, false);
});
