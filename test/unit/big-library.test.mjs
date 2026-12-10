// Issue #59: the generated big library used for timing is a valid manifest.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bigComponents } from "../../scripts/make-big-library.mjs";
import { validate } from "../../bridge/validate.mjs";
import { loadPanel } from "../support/panel.mjs";

const schema = JSON.parse(readFileSync(new URL("../../schema/division-manifest-1.schema.json", import.meta.url), "utf8"));

test("make-big-library writes a valid 1,000-component manifest with unique ids and files", () => {
  const components = bigComponents(1000);
  assert.equal(components.length, 1000);
  assert.equal(new Set(components.map((c) => c.id)).size, 1000);
  assert.equal(new Set(components.map((c) => c.svg)).size, 1000);
  const manifest = { format: "division-manifest@1", library: "Big", version: 1, exportedAt: "2026-12-07T00:00:00.000Z", count: 1000, components };
  assert.deepEqual(validate(schema, manifest), []);
});

test("the panel groups and searches 1,000 components quickly", () => {
  const p = loadPanel();
  const components = bigComponents(1000);
  const t0 = performance.now();
  const cards = p.groupBySet(components);
  for (const q of ["control", "size=large", "glyph 99", "zzz"]) p.matching(cards, q, "");
  const ms = performance.now() - t0;
  assert.ok(cards.length > 200 && cards.length < 400, `${cards.length} cards`);
  assert.ok(ms < 200, `took ${ms.toFixed(1)} ms`); // about 3 ms on a 2024 Mac
});
