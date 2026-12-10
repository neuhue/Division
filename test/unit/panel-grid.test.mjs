import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";

function library(n) {
  const components = [];
  for (let i = 0; i < n; i++) components.push({ name: "Icon " + i, set: null, variant: null, page: "Icons", thumb: `assets/i${i}.png`, svg: `assets/i${i}.svg` });
  return { format: "division-manifest@1", library: "Lib", version: 2, count: n, components };
}

function open(n) {
  return loadPanel({ files: { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: JSON.stringify(library(n)) } });
}

const grid = (p) => p.grid;
const more = (p) => p.widgets.find((w) => w.kind === "Button" && w.text.startsWith("Show"))
  || p.widgets.filter((w) => w.kind === "Button")[1];

test("pageLimit grows a page at a time and never passes the total", () => {
  const p = loadPanel();
  assert.equal(p.pageLimit(500, 1), p.PAGE);
  assert.equal(p.pageLimit(500, 2), p.PAGE * 2);
  assert.equal(p.pageLimit(10, 3), 10);
  assert.equal(p.pageLimit(0, 1), 0);
});

test("shortName keeps short names and trims long ones with an ellipsis", () => {
  const p = loadPanel();
  assert.equal(p.shortName("Button", 12), "Button");
  assert.equal(p.shortName("Chat Response Actions", 12), "Chat Respon…");
  assert.equal(p.shortName("Chat Response Actions", 12).length, 12);
});

test("matching filters by name, variant values and page, case-insensitively", () => {
  const p = loadPanel();
  const cs = p.groupBySet([
    { id: "1", name: "Button", set: "Button", variant: { Size: "Large" }, page: "Buttons" },
    { id: "2", name: "Avatar", set: null, variant: null, page: "People" },
  ]);
  assert.equal(p.matching(cs, "").length, 2);
  assert.deepEqual([...p.matching(cs, "LARGE").map((c) => c.name)], ["Button"]);
  assert.deepEqual([...p.matching(cs, "people").map((c) => c.name)], ["Avatar"]);
});

test("the grid fills a batch at a time, then stops at one page", () => {
  const p = open(150);
  assert.equal(grid(p).items.length, p.BATCH, "first batch is built straight away");
  p.runTimers();
  assert.equal(grid(p).items.length, p.PAGE);
  assert.equal(more(p).hidden, false);
  assert.equal(more(p).text, "Show 60 more");
});

test("Show more adds the next page, and hides when everything is shown", () => {
  const p = open(150);
  p.runTimers();
  more(p).onClick();
  p.runTimers();
  assert.equal(grid(p).items.length, 120);
  assert.equal(more(p).text, "Show 30 more");
  more(p).onClick();
  p.runTimers();
  assert.equal(grid(p).items.length, 150);
  assert.equal(more(p).hidden, true);
});

test("a new search starts the grid again from the top", () => {
  const p = open(150);
  p.runTimers();
  p.search.getText = () => "icon 1";
  p.render();
  p.runTimers();
  // "icon 1", "icon 10".."icon 19", "icon 100".."icon 149"
  assert.equal(grid(p).items.length, 60);
});

test("a small library needs no Show more button", () => {
  const p = open(5);
  p.runTimers();
  assert.equal(grid(p).items.length, 5);
  assert.equal(more(p).hidden, true);
});
