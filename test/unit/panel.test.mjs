import { test } from "node:test";
import assert from "node:assert/strict";
import { loadPanel } from "../support/panel.mjs";

const SETTINGS = "/Scripts/Division_assets/settings.json";

test("expandHome only expands a leading ~", () => {
  const p = loadPanel();
  assert.equal(p.expandHome("~", "/fake-home/a"), "/fake-home/a");
  assert.equal(p.expandHome("~/cache", "/fake-home/a"), "/fake-home/a/cache");
  assert.equal(p.expandHome("/x/~/y", "/fake-home/a"), "/x/~/y");
  assert.equal(p.expandHome("~other/cache", "/fake-home/a"), "~other/cache");
});

test("parseSettings reads the cache path", () => {
  const p = loadPanel();
  assert.deepEqual({ ...p.parseSettings('{"cache":"~/c/"}', "/fake-home/a") }, { cache: "/fake-home/a/c" });
  assert.match(p.parseSettings("nope", "/h").error, /not valid JSON/);
  assert.match(p.parseSettings("{}", "/h").error, /no "cache"/);
  assert.match(p.parseSettings('{"cache":""}', "/h").error, /no "cache"/);
});

test("labelFor joins variant values", () => {
  const p = loadPanel();
  assert.equal(p.labelFor({ name: "Avatar" }), "Avatar");
  assert.equal(p.labelFor({ name: "Button", variant: { Size: "Large", State: "Default" } }), "Button / Large, Default");
});

test("explains missing settings in plain words", () => {
  const p = loadPanel();
  assert.equal(p.CACHE, null);
  assert.equal(p.msgTitle.text, "Division isn't set up yet");
  assert.equal(p.msgBox.hidden, false);
  assert.match(p.settingsError, /install-panel\.sh/);
});

test("asks to be opened from the Scripts menu when scriptLocation is blank", () => {
  const p = loadPanel({ scriptLocation: "" });
  assert.match(p.settingsError, /Window > Scripts/);
});

test("loads the library named in the cache from settings", () => {
  const manifest = { format: "division-manifest@1", library: "Lib", version: 4, count: 1, components: [{ name: "Dot", page: "P", thumb: "t.png" }] };
  const p = loadPanel({
    files: {
      [SETTINGS]: '{"cache":"~/cache"}',
      "/fake-home/tester/cache/manifest.json": JSON.stringify(manifest),
    },
  });
  assert.equal(p.CACHE, "/fake-home/tester/cache");
  assert.equal(p.manifest.version, 4);
  assert.ok(p.labels.includes("Lib  ·  v4"));
});

test("a manifest in an unknown format isn't loaded, and the panel says why", () => {
  const manifest = { format: "division-manifest@3", library: "Lib", version: 4, count: 0, components: [] };
  const p = loadPanel({
    files: { [SETTINGS]: '{"cache":"~/cache"}', "/fake-home/tester/cache/manifest.json": JSON.stringify(manifest) },
  });
  assert.equal(p.manifest, null);
  assert.match(p.settingsError, /division-manifest@3/);
});

test("hoistTextPositions copies the first tspan's x/y onto <text>", () => {
  const p = loadPanel();
  const figma = '<text id="Label" fill="#0B1012" xml:space="preserve" font-size="16"><tspan x="50.5" y="29.344">Fuyu</tspan></text>';
  assert.equal(
    p.hoistTextPositions(figma),
    '<text id="Label" fill="#0B1012" xml:space="preserve" font-size="16" x="50.5" y="29.344"><tspan x="50.5" y="29.344">Fuyu</tspan></text>',
  );
});

test("hoistTextPositions handles several labels and multi-line text", () => {
  const p = loadPanel();
  const svg =
    '<g><text id="A"><tspan x="1" y="2">a</tspan></text><path d="M0 0"/>' +
    '<text id="B"><tspan x="3" y="4">line one</tspan><tspan x="3" y="24">line two</tspan></text></g>';
  const out = p.hoistTextPositions(svg);
  assert.match(out, /<text id="A" x="1" y="2">/);
  assert.match(out, /<text id="B" x="3" y="4">/);
  assert.equal((out.match(/<text /g) || []).length, 2);
});

test("hoistTextPositions leaves text that already has a position alone", () => {
  const p = loadPanel();
  const placed = '<text x="9" y="9"><tspan x="1" y="2">a</tspan></text>';
  const bare = "<text>plain</text>";
  const textPath = '<svg><textPath href="#p">x</textPath></svg>';
  assert.equal(p.hoistTextPositions(placed), placed);
  assert.equal(p.hoistTextPositions(bare), bare);
  assert.equal(p.hoistTextPositions(textPath), textPath);
});

test("every exported fixture label gains a position", () => {
  const p = loadPanel();
  const svg =
    '<svg><text id="Label" style="white-space: pre" letter-spacing="0px"><tspan x="20" y="29.344">Button</tspan></text></svg>';
  assert.match(p.hoistTextPositions(svg), /letter-spacing="0px" x="20" y="29.344">/);
});

test("refreshMessage always says what Refresh did", () => {
  const p = loadPanel();
  assert.equal(p.refreshMessage(0, 1), "Loaded library v1.");
  assert.equal(p.refreshMessage(1, 1), "Library is up to date (v1).");
  assert.equal(p.refreshMessage(1, 2), "Updated library from v1 to v2.");
  assert.equal(p.refreshMessage(1, 0), "");
});

test("formatProblem accepts @1 and the @2 draft, explains anything else", () => {
  const p = loadPanel();
  assert.equal(p.formatProblem({ format: "division-manifest@1" }), "");
  assert.equal(p.formatProblem({ format: "division-manifest@2" }), "");
  assert.match(p.formatProblem({ format: "division-manifest@3" }), /doesn't know \(division-manifest@3\)/);
  assert.match(p.formatProblem({}), /no format/);
});

// ---- drawShadows: Figma drop shadows and focus rings survive Cavalry's import ----

const fx = (values, extra = "") => `<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>${extra}<feComposite in2="hardAlpha" operator="out"/><feColorMatrix type="matrix" values="${values}"/><feBlend mode="normal" in2="BackgroundImageFix" result="effect1_dropShadow_1_1"/>`;
const ORANGE = "0 0 0 0 0.87451 0 0 0 0 0.337255 0 0 0 0 0.231373 0 0 0 1 0";
const LIGHT = "0 0 0 0 0.94902 0 0 0 0 0.952941 0 0 0 0 0.956863 0 0 0 1 0";
const SOFT = "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0";
// The shape of Fuyu's Button / Focus export, cut down.
const focusSvg = `<svg width="74" height="44" fill="none"><g id="Button" filter="url(#f1)">
<path d="M4 6H70V40H4Z" fill="#0B1012"/>
<text id="Label" fill="#E8E9EA"><tspan x="16" y="26">Button</tspan></text>
</g><defs><filter id="f1"><feFlood flood-opacity="0" result="BackgroundImageFix"/>
${fx(ORANGE, '<feMorphology radius="4" operator="dilate" in="SourceAlpha" result="e1"/><feOffset/>')}
${fx(LIGHT, '<feMorphology radius="2" operator="dilate" in="SourceAlpha" result="e2"/><feOffset/>')}
<feBlend mode="normal" in="SourceGraphic" in2="effect2_dropShadow_1_1" result="shape"/></filter></defs></svg>`;

test("parseShadows reads Figma's spread, offset, blur and colour, bottom first", () => {
  const p = loadPanel();
  const body = focusSvg.split("<filter id=\"f1\">")[1];
  assert.deepEqual(JSON.parse(JSON.stringify(p.parseShadows(body))), [
    { dx: 0, dy: 0, spread: 4, blur: 0, color: "#df563b", alpha: 1 },
    { dx: 0, dy: 0, spread: 2, blur: 0, color: "#f2f3f4", alpha: 1 },
  ]);
  const soft = p.parseShadows(fx(SOFT, '<feOffset dy="4"/><feGaussianBlur stdDeviation="6"/>'));
  assert.deepEqual(JSON.parse(JSON.stringify(soft)), [{ dx: 0, dy: 4, spread: 0, blur: 6, color: "#000000", alpha: 0.25 }]);
});

test("drawShadows draws focus rings as stroked copies behind the group's shapes", () => {
  const p = loadPanel();
  const out = p.drawShadows(focusSvg);
  const rings = out.match(/<g id="Focus ring">.*?<\/g>/g);
  assert.equal(rings.length, 2);
  assert.match(rings[0], /<path d="M4 6H70V40H4Z" fill="#df563b" stroke="#df563b" stroke-width="8" stroke-linejoin="round"\/>/);
  assert.match(rings[1], /stroke="#f2f3f4" stroke-width="4"/);
  // Rings come first inside the group (so they sit behind), the original is untouched.
  assert.ok(out.indexOf('<g id="Focus ring">') < out.indexOf('<path d="M4 6H70V40H4Z" fill="#0B1012"/>'));
  assert.ok(out.includes('<path d="M4 6H70V40H4Z" fill="#0B1012"/>'));
  assert.equal((out.match(/<tspan/g) || []).length, 1); // text isn't copied
});

test("drawShadows names blurred shadows for Cavalry's blur and moves them by the offset", () => {
  const p = loadPanel();
  const svg = `<svg><g id="Card" filter="url(#f2)"><rect x="20" y="12" width="80" height="48" rx="8" fill="white"/></g>` +
    `<defs><filter id="f2">${fx(SOFT, '<feOffset dy="4"/><feGaussianBlur stdDeviation="6"/>')}</filter></defs></svg>`;
  const out = p.drawShadows(svg);
  assert.match(out, /<g id="Drop shadow \(blur 6\)" transform="translate\(0 4\)"><rect x="20" y="12" width="80" height="48" rx="8" fill="#000000" fill-opacity="0.25"\/><\/g>/);
});

test("drawShadows skips masked borders, unfilled strokes and nested groups when copying", () => {
  const p = loadPanel();
  const svg = `<svg fill="none"><g id="Field" filter="url(#f1)"><mask id="m" fill="white"><path d="M0 0H9V9Z"/></mask>` +
    `<path d="M1 1H8V8Z" fill="white"/><path d="M2 2H7" fill="#000" mask="url(#m)"/>` +
    `<g id="Icon"><path d="M3 3H6V6Z" fill="#111"/></g><path d="M4 4L5 5" stroke="#000"/></g>` +
    `<defs><filter id="f1">${fx(ORANGE, '<feMorphology radius="4" operator="dilate" in="SourceAlpha" result="e1"/><feOffset/>')}</filter></defs></svg>`;
  const ring = p.drawShadows(svg).match(/<g id="Focus ring">(.*?)<\/g>/)[1];
  assert.equal(ring, '<path d="M1 1H8V8Z" fill="#df563b" stroke="#df563b" stroke-width="8" stroke-linejoin="round"/>');
});

test("drawShadows leaves inner shadows, layer blurs and filter-free SVGs alone", () => {
  const p = loadPanel();
  const inner = `<svg><g filter="url(#i)"><rect width="9" height="9" fill="#fff"/></g><defs><filter id="i">` +
    `<feColorMatrix in="SourceAlpha" type="matrix" values="0" result="hardAlpha"/><feOffset dy="2"/><feComposite in2="hardAlpha" operator="arithmetic" k2="-1" k3="1"/>` +
    `<feColorMatrix type="matrix" values="${SOFT}"/><feBlend mode="normal" in2="shape" result="effect1_innerShadow_1_1"/></filter></defs></svg>`;
  assert.equal(p.drawShadows(inner), inner);
  const blur = `<svg><g filter="url(#b)"><rect width="9" height="9" fill="#fff"/></g><defs><filter id="b"><feGaussianBlur stdDeviation="2" result="effect1_foregroundBlur"/></filter></defs></svg>`;
  assert.equal(p.drawShadows(blur), blur);
  const plain = '<svg><g id="A"><rect width="9" height="9" fill="#fff"/></g></svg>';
  assert.equal(p.drawShadows(plain), plain);
});
