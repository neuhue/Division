import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";
const LIB = {
  format: "division-manifest@1", library: "Lib", version: 3, count: 2,
  components: [
    { id: "1", name: "Arrow", set: null, variant: null, page: "Icon", thumb: "assets/a.png", svg: "assets/a.svg" },
    { id: "2", name: "Dot", set: null, variant: null, page: "Shapes", thumb: "assets/d.png", svg: "assets/d.svg" },
  ],
};
const plain = (x) => JSON.parse(JSON.stringify(x));
const base = { cache: "/c", settingsError: "", problem: "", manifest: LIB, total: 2, shown: 2, query: "", page: "" };

function open(files) {
  const p = loadPanel({ files: { [SETTINGS]: '{"cache":"~/cache"}', ...files } });
  p.runTimers();
  return p;
}

test("panelMessage is null when there is something to show", () => {
  const p = loadPanel();
  assert.equal(p.panelMessage(base), null);
});

test("panelMessage covers every empty and error state with a next step", () => {
  const p = loadPanel();
  const cases = [
    [{ cache: null, settingsError: "No settings yet. Run install." }, /isn't set up/, ["refresh"]],
    [{ manifest: null, problem: "missing" }, /No library yet/, ["refresh"]],
    [{ manifest: null, problem: "unreadable" }, /couldn't be read/, ["refresh"]],
    [{ manifest: null, problem: "format", settingsError: "Update Division." }, /newer Division/, ["refresh"]],
    [{ total: 0, shown: 0 }, /no components yet/, ["refresh"]],
    [{ shown: 0, query: "zzz" }, /Nothing matches “zzz”$/, ["clearSearch"]],
    [{ shown: 0, query: "zzz", page: "Icon" }, /on the page “Icon”/, ["clearSearch", "allPages"]],
    [{ shown: 0, page: "Icon" }, /^Nothing on the page/, ["allPages"]],
  ];
  for (const [over, title, actions] of cases) {
    const m = p.panelMessage({ ...base, ...over });
    assert.match(m.title, title);
    assert.deepEqual(plain(m.actions), actions);
    assert.ok(m.lines.length > 0 && m.lines.every((l) => l.length <= 50), "short lines: " + m.lines);
  }
});

test("no manifest yet shows the three steps, not an empty grid", () => {
  const p = open({});
  assert.equal(p.msgTitle.text, "No library yet");
  assert.equal(p.msgBox.hidden, false);
  assert.equal(p.gridBox.hidden, true);
  assert.match(plain(p.msgLines.items.map((l) => l.text)).join("\n"), /npm run bridge/);
});

test("a half-written manifest says to try again in a moment", () => {
  const p = open({ [CACHE + "/manifest.json"]: '{"format": "division-mani' });
  assert.match(p.msgTitle.text, /couldn't be read/);
});

test("Clear search brings the grid back", () => {
  const p = open({ [CACHE + "/manifest.json"]: JSON.stringify(LIB) });
  let text = "zzz";
  p.search.getText = () => text;
  p.search.setText = (v) => { text = v; };
  p.render();
  assert.equal(p.gridBox.hidden, true);
  const clear = p.msgButtons.items.find((b) => b.arg === "Clear search");
  clear.onClick();
  p.runTimers();
  assert.equal(p.gridBox.hidden, false);
  assert.equal(p.msgBox.hidden, true);
  assert.equal(p.grid.items.length, 2);
});

test("missing pictures are counted in the status line", () => {
  const p = open({ [CACHE + "/manifest.json"]: JSON.stringify(LIB), [CACHE + "/assets/a.png"]: "png" });
  assert.match(p.status.text, /2 of 2 shown\. 1 picture is missing: export again from Figma/);
});
