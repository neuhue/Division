// The golden fixture goes through the bridge and comes out byte for byte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startBridge } from "../support/bridge.mjs";
import { fixtureExport } from "../../scripts/load-fixture.mjs";

const fixture = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "fixtures", "library-basic");

test("library-basic round-trips through the bridge", async () => {
  const b = await startBridge();
  try {
    const body = await fixtureExport(fixture);
    const res = await b.post(body);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, version: 1, written: 6, removed: 0 });

    for (const c of body.manifest.components) {
      for (const f of [c.svg, c.thumb]) {
        assert.deepEqual(await readFile(path.join(b.cache, f)), await readFile(path.join(fixture, f)), f);
      }
    }
    assert.deepEqual(
      JSON.parse(await readFile(path.join(b.cache, "manifest.json"), "utf8")),
      JSON.parse(await readFile(path.join(fixture, "manifest.json"), "utf8")),
    );
  } finally {
    await b.close();
  }
});
