// division-manifest@1: the schema, the fixtures, the README example and the
// exporter's real output must all agree.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { validate, validateManifest, manifestSchemaV1 } from "../../bridge/validate.mjs";

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const fixtureDirs = readdirSync(path.join(repo, "fixtures"), { withFileTypes: true }).filter((d) => d.isDirectory());
const basic = () => JSON.parse(readFileSync(path.join(repo, "fixtures/library-basic/manifest.json"), "utf8"));

for (const d of fixtureDirs) {
  test(`fixture ${d.name} is valid`, () => {
    const m = JSON.parse(readFileSync(path.join(repo, "fixtures", d.name, "manifest.json"), "utf8"));
    assert.deepEqual(validateManifest(m), []);
  });
}

test("README example is valid", () => {
  const readme = readFileSync(path.join(repo, "README.md"), "utf8");
  const block = readme.split("## Manifest format")[1].match(/```json\n([\s\S]*?)```/)[1];
  const m = JSON.parse(block);
  m.count = m.components.length; // the example abbreviates the list
  assert.deepEqual(validateManifest(m), []);
});

test("extra optional fields are allowed (additive changes need no bump, ADR-0003)", () => {
  const m = basic();
  m.futureField = { anything: true };
  m.components[0].tags = ["new"];
  assert.deepEqual(validateManifest(m), []);
});

const bad = {
  "unknown format": (m) => { m.format = "division-manifest@99"; },
  "@2 without variables and styles": (m) => { m.format = "division-manifest@2"; },
  "missing library": (m) => { delete m.library; },
  "version 0": (m) => { m.version = 0; },
  "version not an integer": (m) => { m.version = 1.5; },
  "exportedAt not ISO": (m) => { m.exportedAt = "yesterday"; },
  "components not an array": (m) => { m.components = {}; },
  "count mismatch": (m) => { m.count = 99; },
  "component missing svg": (m) => { delete m.components[0].svg; },
  "svg path escapes with ..": (m) => { m.components[0].svg = "assets/../../evil.svg"; },
  "svg path outside assets/": (m) => { m.components[0].svg = "manifest.svg"; },
  "svg path absolute": (m) => { m.components[0].svg = "/etc/x.svg"; },
  "thumb not a png": (m) => { m.components[0].thumb = "assets/x.jpg"; },
  "hash wrong shape": (m) => { m.components[0].hash = "0"; },
  "variant value not a string": (m) => { m.components[0].variant.Size = 3; },
  "set is a number": (m) => { m.components[0].set = 1; },
  "negative width": (m) => { m.components[0].width = -1; },
  "empty name": (m) => { m.components[0].name = ""; },
};
for (const [name, breakIt] of Object.entries(bad)) {
  test(`rejects: ${name}`, () => {
    const m = basic();
    breakIt(m);
    assert.notDeepEqual(validateManifest(m), []);
  });
}

test("errors are readable and point at the field", () => {
  const m = basic();
  m.components[1].hash = 5;
  assert.deepEqual(validateManifest(m), ["manifest.components[1].hash should be string, got integer"]);
});

test("validator refuses schema keywords it doesn't implement", () => {
  assert.throws(() => validate({ type: "object", oneOf: [] }, {}), /Unsupported schema keyword "oneOf"/);
});

test("schema uses only supported keywords", () => {
  assert.doesNotThrow(() => validate(manifestSchemaV1, basic()));
});

// Run the real exporter (figma-plugin/code.js) against a fake Figma file and
// validate what it would send to the bridge.
async function runFakeExport({ includeData = false } = {}) {
  const src = readFileSync(path.join(repo, "figma-plugin/code.js"), "utf8");
  const page = { type: "PAGE", name: "Components", parent: null };
  const set = { type: "COMPONENT_SET", name: "Button", parent: page };
  const node = (id, name, parent, w, h) => ({
    type: "COMPONENT", id, key: `key-${id}`, name, parent, width: w, height: h,
    async exportAsync(opts) { return opts.format === "SVG_STRING" ? `<svg id="${id}"/>` : new Uint8Array([137, 80, 78, 71]); },
  });
  const nodes = [
    node("1:1", "Size=Large, State=Default", set, 132.4, 44),
    node("1:2", "Size=Small, State=Hover", set, 96, 32),
    node("2:1", "Avatar", page, 48, 48),
    node("3:1", "_Private", page, 10, 10),
  ];
  let sent;
  const color = { r: 0.87, g: 0.34, b: 0.23, a: 1 };
  const figma = {
    showUI() {},
    variables: {
      getLocalVariableCollectionsAsync: async () => [
        { id: "VariableCollectionId:1:1", key: "c1", name: "Colors", defaultModeId: "1:0",
          modes: [{ modeId: "1:0", name: "Light" }, { modeId: "1:1", name: "Dark" }], hiddenFromPublishing: false },
        { id: "VariableCollectionId:9:9", key: "c9", name: "Internal", defaultModeId: "9:0",
          modes: [{ modeId: "9:0", name: "Mode 1" }], hiddenFromPublishing: true },
      ],
      getLocalVariablesAsync: async () => [
        { id: "VariableID:1:2", key: "v1", name: "focus/ring", variableCollectionId: "VariableCollectionId:1:1",
          resolvedType: "COLOR", description: "", scopes: ["ALL_SCOPES"],
          valuesByMode: { "1:0": color, "1:1": { type: "VARIABLE_ALIAS", id: "VariableID:1:3" } } },
        { id: "VariableID:1:3", key: "v2", name: "radius/sm", variableCollectionId: "VariableCollectionId:1:1",
          resolvedType: "FLOAT", scopes: [], valuesByMode: { "1:0": 2, "1:1": 2 } },
        { id: "VariableID:9:1", key: "v9", name: "secret", variableCollectionId: "VariableCollectionId:9:9",
          resolvedType: "STRING", scopes: [], valuesByMode: { "9:0": "x" } },
      ],
    },
    getLocalPaintStylesAsync: async () => [
      { id: "S:1", key: "s1", name: "Brand/Primary", type: "PAINT", description: "", paints: [{ type: "SOLID", color: { r: 0, g: 0, b: 0 }, opacity: 1 }] },
      { id: "S:2", key: "s2", name: "_draft", type: "PAINT", description: "", paints: [] },
    ],
    getLocalTextStylesAsync: async () => [
      { id: "S:3", key: "s3", name: "Body/Medium", type: "TEXT", description: "", fontName: { family: "Atkinson Hyperlegible Next", style: "Medium" },
        fontSize: 14, letterSpacing: { unit: "PIXELS", value: 0 }, lineHeight: { unit: "AUTO" }, paragraphSpacing: 0, textCase: "ORIGINAL", textDecoration: "NONE" },
    ],
    getLocalEffectStylesAsync: async () => [
      { id: "S:4", key: "s4", name: "Focus ring", type: "EFFECT", description: "",
        effects: [{ type: "DROP_SHADOW", color, offset: { x: 0, y: 0 }, radius: 0, spread: 4, visible: true, blendMode: "NORMAL" }] },
    ],
    getLocalGridStylesAsync: async () => [],
    root: { name: "Fake library", findAllWithCriteria: () => nodes },
    loadAllPagesAsync: async () => {},
    clientStorage: { getAsync: async () => undefined, setAsync: async () => {} },
    base64Encode: (bytes) => Buffer.from(bytes).toString("base64"),
    ui: { postMessage(msg) { if (msg.type === "send") sent = msg; } },
  };
  const ctx = { figma, __html__: "", console };
  vm.runInNewContext(src, ctx);
  await figma.ui.onmessage({ type: "export", force: false, includeData });
  assert.ok(sent, "exporter sent nothing");
  return JSON.parse(JSON.stringify(sent.manifest)); // leave the vm realm
}

test("the exporter's real output is valid", async () => {
  const manifest = await runFakeExport();
  assert.equal(manifest.format, "division-manifest@1");
  assert.equal(manifest.count, 3); // _Private skipped
  assert.equal("variables" in manifest, false);
  assert.deepEqual(validateManifest(manifest), []);
});

test("with variables and styles on, the exporter's output is a valid @2 draft", async () => {
  const manifest = await runFakeExport({ includeData: true });
  assert.equal(manifest.format, "division-manifest@2");
  assert.deepEqual(validateManifest(manifest), []);
  assert.deepEqual(manifest.variables.collections.map((c) => c.name), ["Colors"]); // hidden one left out
  assert.deepEqual(manifest.variables.variables.map((v) => v.name), ["focus/ring", "radius/sm"]);
  assert.deepEqual(manifest.variables.variables[0].valuesByMode["1:1"], { type: "VARIABLE_ALIAS", id: "VariableID:1:3" });
  assert.deepEqual(manifest.styles.map((s) => `${s.type} ${s.name}`), ["PAINT Brand/Primary", "TEXT Body/Medium", "EFFECT Focus ring"]);
  assert.equal(manifest.styles[1].fontSize, 14);
});

test("@2 draft schema uses only supported keywords, and @1 manifests don't pass it", async () => {
  const { manifestSchemaV2 } = await import("../../bridge/validate.mjs");
  assert.doesNotThrow(() => validate(manifestSchemaV2, basic()));
  assert.notDeepEqual(validate(manifestSchemaV2, basic()), []);
});

test("@2 rejects a variable with an unknown type and a style with no name", () => {
  const m = JSON.parse(readFileSync(path.join(repo, "fixtures/library-basic-v2/manifest.json"), "utf8"));
  m.variables.variables[0].resolvedType = "GRADIENT";
  m.styles[0].name = "";
  assert.equal(validateManifest(m).length, 2);
});
