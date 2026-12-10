import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";
const CACHE = "/fake-home/tester/cache";
const THUMB = "assets/button/icon-button-43_9.png";

function lib(hash) {
  return JSON.stringify({ format: "division-manifest@1", library: "Lib", version: 7, count: 1, components: [
    { id: "43:9", name: "Icon Button", set: null, variant: null, page: "Button", thumb: THUMB, svg: "assets/b.svg", hash },
  ] });
}

test("thumbCopyName puts the hash in the name, so a new design gets a new path", () => {
  const p = loadPanel();
  assert.equal(p.thumbCopyName(THUMB, "ccc9b09f"), "assets-button-icon-button-43_9-ccc9b09f.png");
  assert.notEqual(p.thumbCopyName(THUMB, "ccc9b09f"), p.thumbCopyName(THUMB, "11112222"));
  assert.equal(p.thumbCopyName(THUMB, ""), "");
  assert.equal(p.thumbCopyName("assets/a b/c+d.png", "1"), "assets-a-b-c-d-1.png");
});

test("cards show a hash-named copy of the thumbnail, made once", () => {
  const files = { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: lib("ccc9b09f"), [CACHE + "/" + THUMB]: "png-v7" };
  const p = loadPanel({ files });
  p.runTimers();
  const copy = "/tmp-cavalry/division-thumbs/assets-button-icon-button-43_9-ccc9b09f.png";
  const card = p.widgets.filter((w) => w.kind === "ImageButton")[0];
  assert.equal(card.arg, copy);
  assert.equal(files[copy], "png-v7");
  p.render();
  p.runTimers();
  assert.equal(p.copies.length, 1, "an existing copy is reused");
});

test("a re-export with a new hash shows the new picture", () => {
  const files = { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: lib("aaaa0006"), [CACHE + "/" + THUMB]: "png-v6" };
  const p = loadPanel({ files });
  p.runTimers();
  files[CACHE + "/manifest.json"] = lib("bbbb0007").replace('"version":7', '"version":8');
  files[CACHE + "/" + THUMB] = "png-v7";
  p.refresh();
  p.runTimers();
  const card = p.widgets.filter((w) => w.kind === "ImageButton").at(-1);
  assert.match(card.arg, /bbbb0007\.png$/);
  assert.equal(files[card.arg], "png-v7");
});

test("falls back to the cache file when there's no hash or the copy fails", () => {
  const files = { [SETTINGS]: '{"cache":"~/cache"}', [CACHE + "/manifest.json"]: lib(undefined) };
  const p = loadPanel({ files });
  p.runTimers();
  assert.equal(p.widgets.filter((w) => w.kind === "ImageButton")[0].arg, CACHE + "/" + THUMB);
  const q = loadPanel({ files: { ...files, [CACHE + "/manifest.json"]: lib("ccc9b09f") } }); // thumbnail file missing
  q.runTimers();
  assert.equal(q.widgets.filter((w) => w.kind === "ImageButton")[0].arg, CACHE + "/" + THUMB);
});
