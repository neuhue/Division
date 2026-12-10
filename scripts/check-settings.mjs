// Checks that an installed Division_assets/settings.json is valid JSON and
// that the panel reads the cache folder from it as expected. Used by CI
// after running an install script.
//
//   node scripts/check-settings.mjs <settings.json> <expected cache folder>
import { readFileSync } from "node:fs";
import os from "node:os";
import vm from "node:vm";

const [file, expected] = process.argv.slice(2);
if (!file || !expected) {
  console.error("usage: node scripts/check-settings.mjs <settings.json> <expected cache folder>");
  process.exit(2);
}

// Run the panel's own parseSettings, with just enough of Cavalry stubbed for
// the file to load.
const src = readFileSync(new URL("../cavalry-panel/Division.js", import.meta.url), "utf8");
const stub = () => new Proxy(function () {}, { get: () => stub(), apply: () => stub(), construct: () => stub() });
const context = { ui: stub(), api: stub(), cavalry: stub(), console: { log() {} } };
try {
  vm.runInNewContext(src, context);
} catch {
  // The panel's start-up code may trip over the stubs; the helpers are defined by then.
}
const text = readFileSync(file, "utf8").replace(/^﻿/, "");
const got = context.parseSettings(text, os.homedir());
const want = expected.replace(/\\/g, "/").replace(/\/+$/, "");
if (got.error || got.cache !== want) {
  console.error(`settings.json gives ${JSON.stringify(got)}, expected cache ${want}`);
  process.exit(1);
}
console.log(`ok: the panel reads cache ${got.cache}`);
