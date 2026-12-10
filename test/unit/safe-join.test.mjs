import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { safeJoin } from "../../bridge/server.mjs";

const cache = path.resolve("/tmp/division-cache");

test("allows paths inside the cache", () => {
  assert.equal(safeJoin(cache, "manifest.json"), path.join(cache, "manifest.json"));
  assert.equal(safeJoin(cache, "assets/a/b.svg"), path.join(cache, "assets/a/b.svg"));
  assert.equal(safeJoin(cache, "assets/../manifest.json"), path.join(cache, "manifest.json"));
});

for (const bad of [
  "../outside.txt",
  "assets/../../outside.txt",
  "/etc/passwd",
  path.join(cache, "..", "escape.txt"),
  "../division-cache-evil/x.svg", // shares the prefix but is a sibling folder
  ".",
  "",
]) {
  test(`refuses ${JSON.stringify(bad)}`, () => {
    assert.throws(() => safeJoin(cache, bad), /Refusing/);
  });
}

test("refuses non-string paths", () => {
  assert.throws(() => safeJoin(cache, undefined), /Refusing/);
  assert.throws(() => safeJoin(cache, 42), /Refusing/);
});
