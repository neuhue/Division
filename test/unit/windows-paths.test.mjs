// Issue #58: Windows paths in the bridge's guard and the panel's settings.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { safeJoin } from "../../bridge/server.mjs";
import { loadPanel } from "../support/panel.mjs";

const win = path.win32;
const cache = "C:\\Users\\<USERNAME>\\Division\\cache";

test("safeJoin allows Windows paths inside the cache", () => {
  assert.equal(safeJoin(cache, "manifest.json", win), cache + "\\manifest.json");
  assert.equal(safeJoin(cache, "assets/button/a.svg", win), cache + "\\assets\\button\\a.svg");
  assert.equal(safeJoin(cache, "assets\\button\\a.svg", win), cache + "\\assets\\button\\a.svg");
});

for (const bad of [
  "..\\outside.txt",
  "assets\\..\\..\\outside.txt",
  "C:\\Windows\\System32\\x.dll",
  "D:\\elsewhere\\x.svg",
  "\\\\server\\share\\x.svg",
  "\\Users\\<USERNAME>\\x.svg",
  "..\\cache-evil\\x.svg", // shares the prefix but is a sibling folder
]) {
  test(`safeJoin refuses Windows path ${JSON.stringify(bad)}`, () => {
    assert.throws(() => safeJoin(cache, bad, win), /Refusing/);
  });
}

test("the panel reads Windows cache paths from settings.json", () => {
  const p = loadPanel();
  assert.deepEqual({ ...p.parseSettings('{"cache":"C:\\\\Users\\\\<USERNAME>\\\\Division\\\\cache\\\\"}', "C:/Users/<USERNAME>") },
    { cache: "C:/Users/<USERNAME>/Division/cache" });
  assert.deepEqual({ ...p.parseSettings('{"cache":"~\\\\Division\\\\cache"}', "C:\\Users\\<USERNAME>") },
    { cache: "C:/Users/<USERNAME>/Division/cache" });
  assert.deepEqual({ ...p.parseSettings('{"cache":"D:/"}', "C:/Users/<USERNAME>") }, { cache: "D:/" });
  assert.deepEqual({ ...p.parseSettings('{"cache":"~"}', "C:\\Users\\<USERNAME>\\") }, { cache: "C:/Users/<USERNAME>" });
  // macOS paths are unchanged.
  assert.deepEqual({ ...p.parseSettings('{"cache":"~/Division/cache/"}', "/Users/<USERNAME>") }, { cache: "/Users/<USERNAME>/Division/cache" });
});

test("isWindowsPlatform reads Cavalry's platform name", () => {
  const p = loadPanel();
  assert.equal(p.isWindowsPlatform("Windows"), true);
  assert.equal(p.isWindowsPlatform("macOS"), false);
  assert.equal(p.isWindowsPlatform(undefined), false);
});

test("on Windows the panel finds its settings through a backslash script folder", () => {
  const SETTINGS = "C:/Users/<USERNAME>/AppData/Roaming/Cavalry/Scripts/Division_assets/settings.json";
  const p = loadPanel({
    platform: "Windows",
    scriptLocation: "C:\\Users\\<USERNAME>\\AppData\\Roaming\\Cavalry\\Scripts",
    home: "C:/Users/<USERNAME>",
    files: { [SETTINGS]: '{"cache":"C:\\\\Users\\\\<USERNAME>\\\\Division\\\\cache"}' },
  });
  assert.equal(p.CACHE, "C:/Users/<USERNAME>/Division/cache");
  assert.ok(p.labels.some((t) => /PowerShell/.test(t)) || p.widgets.some((w) => /PowerShell/.test(w.text || "")),
    "the no-library message names PowerShell");
});

test("on Windows, missing settings point to the PowerShell installer", () => {
  const p = loadPanel({ platform: "Windows", scriptLocation: "C:\\Scripts" });
  assert.match(p.settingsError, /PowerShell.*scripts\\install-panel\.ps1/);
});
