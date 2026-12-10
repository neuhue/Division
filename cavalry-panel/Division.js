// Division — a Figma library panel for Cavalry
//
// Install: run scripts/install-panel.sh (macOS) or scripts\install-panel.ps1
//          (Windows) from the repo, then open it from the Scripts menu.
//          (Manual install: copy this file to Cavalry's Scripts folder,
//          ~/Library/Application Support/Cavalry/Scripts on macOS or
//          %APPDATA%\Cavalry\Scripts on Windows, and create
//          Division_assets/settings.json next to it; see the README.)
//
// It reads the cache the Division bridge writes (manifest.json + assets/)
// and lets you place any component into the active composition as
// editable layers. Placed layers are plain copies: nothing syncs after that.
//
// Every Cavalry call here was confirmed in the milestone 1 spike against
// Cavalry's API metadata and Script UI docs (via the Cavalry MCP), and the
// placement path was run live in Cavalry.

// ---- Settings ---------------------------------------------------------
// The cache folder is not hard-coded. It comes from a small settings file
// that sits next to this script, following Cavalry's "<script>_assets"
// convention:
//
//   <Scripts folder>/Division_assets/settings.json
//   { "cache": "/path/to/Division/cache" }
//
// The install script writes it for you. A leading "~" means your home
// folder. Windows paths may use backslashes (escaped in JSON: "C:\\Users\\...").
var SETTINGS_FILE = "Division_assets/settings.json";
var CACHE = null;       // resolved by loadSettings()
var settingsError = ""; // plain-language reason when CACHE is null
// The grid is built a few cards at a time (see "Lazy loading" below) so the
// panel never freezes, and a page at a time so huge libraries stay light.
var CARD_W = 210;    // the largest a card's picture is drawn, in pixels
var CARD_H = 110;
var PAGE = 60;       // cards per page; "Show more" adds the next page
var BATCH = 12;      // cards built per timer tick
var BATCH_MS = 10;   // pause between ticks, so Cavalry stays responsive
var CAPTION = 18;    // characters per caption line (two lines at most)

// Pure helpers, kept free of Cavalry calls so they are easy to test.

// Windows paths come with backslashes (C:\Users\<USERNAME>\Division\cache).
// Cavalry is built on Qt, which reads forward slashes on every system, so
// the panel uses those. VERIFY: confirmed on macOS only; try on Windows.
function forwardSlashes(p) {
  return String(p).replace(/\\/g, "/");
}

function expandHome(p, home) {
  if (p === "~") return trimSlash(forwardSlashes(home));
  if (p.indexOf("~/") === 0) return trimSlash(forwardSlashes(home)) + p.substring(1);
  return p;
}

// Drops trailing slashes, but keeps a root: "/" or a Windows drive "C:/".
function trimSlash(p) {
  while (p.length > 1 && p.charAt(p.length - 1) === "/" && !/^[A-Za-z]:\/$/.test(p)) p = p.substring(0, p.length - 1);
  return p;
}

// Pure: is this the Windows build of Cavalry? (api.getPlatform() says
// "Windows" or "macOS".)
function isWindowsPlatform(name) {
  return /^win/i.test(String(name || ""));
}

var ON_WINDOWS = false;
try {
  ON_WINDOWS = isWindowsPlatform(api.getPlatform()); // VERIFY: says "Windows" on the Windows build ("macOS" confirmed)
} catch (e) { /* older Cavalry: assume macOS */ }

// What to type to install or update the panel, on this system.
var SHELL_NAME = ON_WINDOWS ? "PowerShell" : "Terminal";
var INSTALL_CMD = ON_WINDOWS ? "scripts\\install-panel.ps1" : "scripts/install-panel.sh";

// Returns { cache: string } or { error: string }.
function parseSettings(text, home) {
  var s;
  try {
    s = JSON.parse(text);
  } catch (e) {
    return { error: "settings.json is not valid JSON (" + e + ")." };
  }
  if (!s || typeof s.cache !== "string" || !s.cache) {
    return { error: "settings.json has no \"cache\" folder in it." };
  }
  return { cache: trimSlash(expandHome(forwardSlashes(s.cache), home)) };
}

// Figma writes each text layer's position on its <tspan> children
// (<text ...><tspan x="50.5" y="29.3">Fuyu</tspan></text>), but Cavalry's
// SVG importer only reads x/y on the <text> element itself. Without them
// every label lands at the SVG's top-left corner, above the shape it belongs
// to. This copies the first tspan's x/y onto its <text> (when the <text> has
// none) so Cavalry places the baseline where Figma did. The exported file in
// the cache is left untouched; only the copy Cavalry imports is changed.
function attrOf(tag, name) {
  var m = new RegExp("\\s" + name + "=\"([^\"]*)\"").exec(tag);
  return m ? m[1] : null;
}

function hoistTextPositions(svg) {
  return svg.replace(/<text\b([^>]*)>([\s\S]*?)<\/text>/g, function (whole, attrs, inner) {
    if (attrOf(attrs, "x") !== null || attrOf(attrs, "y") !== null) return whole;
    var span = /<tspan\b([^>]*)>/.exec(inner);
    if (!span) return whole;
    var x = attrOf(span[1], "x");
    var y = attrOf(span[1], "y");
    if (x === null && y === null) return whole;
    var add = (x !== null ? " x=\"" + x + "\"" : "") + (y !== null ? " y=\"" + y + "\"" : "");
    return "<text" + attrs + add + ">" + inner + "</text>";
  });
}

// Cavalry's SVG importer drops every <filter>, so Figma's effects vanish:
// focus rings (drop shadows with spread and no blur) and ordinary drop
// shadows. This redraws each drop shadow as plain shapes the importer keeps:
// a copy of the filtered group's own filled shapes, in the shadow colour,
// moved by the offset, with a stroke of twice the spread and round joins
// (that grows a shape by exactly the spread). The copies go first inside the
// group, so they sit behind it. A shadow with blur is named
// "Drop shadow (blur N)" so place() can add Cavalry's own blur to it.
// Inner shadows and layer/background blurs are left as they are.
var SHADOW_SHAPES = { path: 1, rect: 1, circle: 1, ellipse: 1, polygon: 1 };

function num(v, fallback) {
  var n = parseFloat(v);
  return isNaN(n) ? fallback : n;
}

function hex2(v) {
  var n = Math.max(0, Math.min(255, Math.round(v * 255)));
  return (n < 16 ? "0" : "") + n.toString(16);
}

// The drop shadows of one Figma <filter> body, bottom first:
// [{ dx, dy, spread, blur, color: "#rrggbb", alpha }]
function parseShadows(body) {
  var out = [];
  var parts = body.split(/<feColorMatrix\b[^>]*\bin="SourceAlpha"[^>]*>/).slice(1);
  for (var i = 0; i < parts.length; i++) {
    var part = parts[i];
    var blend = /<feBlend\b[^>]*\bresult="([^"]*)"/.exec(part);
    if (!blend || blend[1].indexOf("dropShadow") === -1) continue; // inner shadow, blur…
    var fx = { dx: 0, dy: 0, spread: 0, blur: 0, color: "#000000", alpha: 1 };
    var m = /<feMorphology\b([^>]*)>/.exec(part);
    if (m && attrOf(m[1], "operator") === "dilate") fx.spread = num(attrOf(m[1], "radius"), 0);
    var o = /<feOffset\b([^>]*)>/.exec(part);
    if (o) { fx.dx = num(attrOf(o[1], "dx"), 0); fx.dy = num(attrOf(o[1], "dy"), 0); }
    var b = /<feGaussianBlur\b([^>]*)>/.exec(part);
    if (b) fx.blur = num(attrOf(b[1], "stdDeviation"), 0);
    var c = /<feColorMatrix\b(?![^>]*\bin=)([^>]*)>/.exec(part);
    var v = c ? (attrOf(c[1], "values") || "").split(/\s+/) : [];
    if (v.length >= 19) {
      fx.color = "#" + hex2(num(v[4], 0)) + hex2(num(v[9], 0)) + hex2(num(v[14], 0));
      fx.alpha = num(v[18], 1);
    }
    out.push(fx);
  }
  return out;
}

// Copies of the group's direct-child filled shapes, recoloured for one shadow.
function shadowLayer(shapes, fx) {
  var name = fx.blur > 0 ? "Drop shadow (blur " + fx.blur + ")" : "Focus ring";
  var a = Math.round(fx.alpha * 1000) / 1000;
  var paint = " fill=\"" + fx.color + "\"" + (a < 1 ? " fill-opacity=\"" + a + "\"" : "");
  if (fx.spread > 0) {
    paint += " stroke=\"" + fx.color + "\"" + (a < 1 ? " stroke-opacity=\"" + a + "\"" : "") +
      " stroke-width=\"" + fx.spread * 2 + "\" stroke-linejoin=\"round\"";
  }
  var move = fx.dx || fx.dy ? " transform=\"translate(" + fx.dx + " " + fx.dy + ")\"" : "";
  var copies = "";
  for (var i = 0; i < shapes.length; i++) {
    copies += shapes[i].replace(/\s(?:id|fill|fill-opacity|stroke|stroke-[a-z]+|mask|opacity|style)="[^"]*"/g, "")
      .replace(/\s*\/>$/, paint + "/>");
  }
  return "<g id=\"" + name + "\"" + move + ">" + copies + "</g>";
}

function drawShadows(svg) {
  var filters = {};
  svg.replace(/<filter\b[^>]*\bid="([^"]*)"[^>]*>([\s\S]*?)<\/filter>/g, function (whole, id, body) {
    filters[id] = parseShadows(body);
    return whole;
  });
  var tag = /<(\/?)([a-zA-Z]+)\b[^>]*?(\/?)>/g;
  var out = "";
  var last = 0;
  var t;
  while ((t = tag.exec(svg))) {
    if (t[1] || t[2] !== "g") continue;
    var ref = /\sfilter="url\(#([^)]*)\)"/.exec(t[0]);
    var fxs = ref && filters[ref[1]];
    if (!fxs || !fxs.length) continue;
    // Collect the group's direct-child filled shapes.
    var shapes = [];
    var depth = 0;
    var scan = new RegExp(tag.source, "g");
    scan.lastIndex = tag.lastIndex;
    var u;
    while ((u = scan.exec(svg))) {
      if (u[1]) { if (depth === 0) break; depth--; continue; }
      if (u[3]) {
        var fill = attrOf(u[0], "fill");
        if (depth === 0 && SHADOW_SHAPES[u[2]] && fill && fill !== "none" && attrOf(u[0], "mask") === null) shapes.push(u[0]);
        continue;
      }
      depth++;
    }
    if (!shapes.length) continue;
    var layers = "";
    for (var i = 0; i < fxs.length; i++) layers += shadowLayer(shapes, fxs[i]);
    out += svg.substring(last, tag.lastIndex) + layers;
    last = tag.lastIndex;
  }
  return out + svg.substring(last);
}

// Finds the shadow groups drawShadows() named "Drop shadow (blur N)" among
// the layers an import made, and gives each Cavalry's own blur. Figma's
// stdDeviation is half its blur radius; Cavalry's Fast Blur amount is a
// radius in pixels.
function blurShadows(layers) {
  for (var i = 0; i < layers.length; i++) {
    var m = /^Drop shadow \(blur ([\d.]+)\)$/.exec(api.getNiceName(layers[i]));
    if (!m) continue;
    var r = parseFloat(m[1]) * 2;
    var blur = api.create("blurFilter", "Shadow blur");
    api.set(blur, { amount: [r, r] });
    api.connect(blur, "id", layers[i], "filters");
    api.rename(layers[i], "Drop shadow");
  }
}

// Cavalry's SVG importer ignores font-weight and font-style, so Figma's
// Medium or Bold text lands as Regular (#65). Before import, each <text>
// with a weight or italic gets a marker on its id ("Label [w500i]"); the
// id becomes the layer's name. After import, applyTextStyles() strips the
// marker and picks the font's own style closest to that weight.
var TEXT_MARK = /^(.*) \[w(\d+)(i?)\]$/;

// Pure: the weight (100-900) and italic of a <text> tag's attributes.
function textStyleOf(attrs) {
  var css = attrOf(attrs, "style") || "";
  var w = attrOf(attrs, "font-weight");
  var m = /font-weight:\s*([a-z0-9]+)/i.exec(css);
  if (w === null && m) w = m[1];
  var it = attrOf(attrs, "font-style");
  var mi = /font-style:\s*([a-z]+)/i.exec(css);
  if (it === null && mi) it = mi[1];
  var weight = w === "bold" ? 700 : w === "normal" || w === null ? 400 : parseInt(w, 10);
  if (!(weight >= 1 && weight <= 1000)) weight = 400;
  return { weight: weight, italic: it === "italic" || it === "oblique" };
}

function markTextStyles(svg) {
  return svg.replace(/<text\b([^>]*)>/g, function (whole, attrs) {
    var st = textStyleOf(attrs);
    if (st.weight === 400 && !st.italic) return whole;
    var mark = " [w" + st.weight + (st.italic ? "i" : "") + "]";
    var id = attrOf(attrs, "id");
    if (id === null) return "<text id=\"Text" + mark + "\"" + attrs + ">";
    return "<text" + attrs.replace(/(\sid=")([^"]*)(")/, function (a, pre, v, post) { return pre + v + mark + post; }) + ">";
  });
}

// Pure: the weight a style name stands for ("SemiBold Italic" -> 600).
var STYLE_WEIGHTS = [
  [/hairline|thin/, 100], [/extra ?light|ultra ?light/, 200], [/semi ?bold|demi ?bold/, 600],
  [/extra ?bold|ultra ?bold/, 800], [/black|heavy/, 900], [/light/, 300], [/medium/, 500], [/bold/, 700],
];
function styleWeight(name) {
  var n = String(name).toLowerCase();
  for (var i = 0; i < STYLE_WEIGHTS.length; i++) if (STYLE_WEIGHTS[i][0].test(n)) return STYLE_WEIGHTS[i][1];
  return 400; // Regular, Book, Roman, Normal, Italic
}

// Pure: of the font's styles, the one closest to weight, italic matching
// when it can. null when there are none.
function pickStyle(styles, weight, italic) {
  var best = null, bestScore = Infinity;
  for (var i = 0; i < (styles || []).length; i++) {
    var isItalic = /italic|oblique/i.test(styles[i]);
    var score = Math.abs(styleWeight(styles[i]) - weight) + (isItalic === !!italic ? 0 : 1000);
    if (score < bestScore) { best = styles[i]; bestScore = score; }
  }
  return best;
}

function applyTextStyles(layers) {
  for (var i = 0; i < layers.length; i++) {
    var m = TEXT_MARK.exec(api.getNiceName(layers[i]));
    if (!m) continue;
    api.rename(layers[i], m[1]);
    if (api.getLayerType(layers[i]) !== "textShape") continue;
    try {
      var font = api.get(layers[i], "font");
      var style = pickStyle(cavalry.getFontStyles(font.font), parseInt(m[2], 10), m[3] === "i");
      if (style && style !== font.style) api.set(layers[i], { font: { font: font.font, style: style } });
    } catch (e) {
      console.log("Division: could not set the text style of " + m[1] + ": " + e);
    }
  }
}

// Figma exports an inside stroke as a ring twice the stroke's width, cut
// down to its inner half by an SVG <mask> holding the shape itself. Cavalry's
// importer ignores <mask>, so the stroke lands twice as thick, half of it
// outside the shape (#66). Cavalry has masks of its own, so markMasks() moves
// each plain white mask's shapes out of the <mask>, to just after the layer
// it cuts, named "Mask [mN]", and names that layer "... [masked mN]". After
// import, applyMasks() connects the shape to the layer's Masks, which hides
// the shape and cuts the ring as Figma does. Masks that are not plain white
// shapes (luminance masks, outside strokes) are left alone.
// The shapes must not stay inside the <mask>: the importer merges a path
// into the one before it when both have the same outline, and Figma puts
// the shape's own fill (same outline) right after the mask.
var MASK_SHAPE = /^(Mask|Clip) \[([mc]\d+)\]$/;
var MASKED_MARK = /^(.*) \[(?:masked|clipped) ([mc]\d+)\]$/;
var WHITE = { white: 1, "#fff": 1, "#ffffff": 1 };
var SELF_CLOSED = /<[a-zA-Z]+\b[^>]*\/>/g;

function isWhite(v) {
  return !!v && WHITE[v.toLowerCase()] === 1;
}

// The mask's shapes, ready to import, or null when it isn't plain white shapes.
// A clip path's shapes may be moved by a transform; a mask's may not.
function maskShapes(attrs, inner, mark, name, clip) {
  var shapes = inner.match(SELF_CLOSED) || [];
  if (!shapes.length || inner.replace(SELF_CLOSED, "").trim() !== "") return null;
  var out = "";
  for (var i = 0; i < shapes.length; i++) {
    if (!SHADOW_SHAPES[/^<([a-zA-Z]+)/.exec(shapes[i])[1]]) return null;
    if (!clip && !isWhite(attrOf(shapes[i], "fill") || attrOf(attrs, "fill"))) return null;
    if (!clip && attrOf(shapes[i], "transform") !== null) return null;
    out += shapes[i].replace(/\s(?:id|fill|fill-opacity|opacity|style|clip-rule)="[^"]*"/g, "")
      .replace(/\s*\/>$/, " fill=\"white\" id=\"" + name + " [" + mark + "]\"/>");
  }
  return out;
}

function markMasks(svg) {
  var masks = {};
  var n = 0;
  svg.replace(/<mask\b([^>]*)>([\s\S]*?)<\/mask>/g, function (whole, attrs, inner) {
    var id = attrOf(attrs, "id");
    var mark = "m" + n;
    var shapes = id ? maskShapes(attrs, inner, mark, "Mask", false) : null;
    if (shapes) { masks[id] = { mark: mark, shapes: shapes, used: false }; n++; }
    return whole;
  });
  // Only a self-closed layer can have the shapes put right after it.
  svg = svg.replace(/<([a-zA-Z]+)\b([^>]*?\smask="url\(#([^)]*)\)"[^>]*?)\s*\/>/g, function (whole, tag, attrs, ref) {
    var m = masks[ref];
    if (!m) return whole;
    m.used = true;
    var name = attrOf(attrs, "id") || "Stroke";
    return "<" + tag + attrs.replace(/\sid="[^"]*"/g, "") + " id=\"" + name + " [masked " + m.mark + "]\"/>" + m.shapes;
  });
  return svg.replace(/(<mask\b([^>]*)>)[\s\S]*?(<\/mask>)/g, function (whole, open, attrs, close) {
    var m = masks[attrOf(attrs, "id")];
    return m && m.used ? open + close : whole;
  });
}

// A Figma frame that clips its content exports as a group with clip-path.
// Cavalry's importer leaves the clip shape at the composition root, outside
// the placed group, clips nothing, and from then on places text at raw SVG
// coordinates, so labels after it land in the wrong spot (#67). markClips()
// does what markMasks() does for masks: it removes the clip-path, puts the
// clip's shapes right after the clipped layer (after its closing tag for a
// group), named "Clip [cN]", and names the layer "... [clipped cN]";
// applyMasks() then connects them to the layer's Masks.
function markClips(svg) {
  var clips = {};
  var n = 0;
  svg.replace(/<clipPath\b([^>]*)>([\s\S]*?)<\/clipPath>/g, function (whole, attrs, inner) {
    var id = attrOf(attrs, "id");
    if (!id || attrOf(attrs, "clipPathUnits") === "objectBoundingBox") return whole;
    var mark = "c" + n;
    var shapes = maskShapes(attrs, inner, mark, "Clip", true);
    if (shapes) { clips[id] = { mark: mark, shapes: shapes, used: false }; n++; }
    return whole;
  });
  if (!n) return svg;
  var tag = /<(\/?)([a-zA-Z]+)\b[^>]*?(\/?)>/g;
  var out = "";
  var last = 0;
  var pending = []; // [{ depth, shapes }] to put after a clipped group closes
  var depth = 0;
  var t;
  while ((t = tag.exec(svg))) {
    if (t[1]) { // closing tag
      depth--;
      if (pending.length && pending[pending.length - 1].depth === depth) {
        out += svg.substring(last, tag.lastIndex) + pending.pop().shapes;
        last = tag.lastIndex;
      }
      continue;
    }
    var ref = /\sclip-path="url\(#([^)]*)\)"/.exec(t[0]);
    var c = ref && clips[ref[1]];
    if (c) {
      c.used = true;
      var name = attrOf(t[0], "id") || "Group";
      var open = t[0].replace(ref[0], "").replace(/\sid="[^"]*"/, "")
        .replace(/^<[a-zA-Z]+/, function (s) { return s + " id=\"" + name + " [clipped " + c.mark + "]\""; });
      out += svg.substring(last, t.index) + open;
      last = tag.lastIndex;
      if (t[3]) { out += c.shapes; continue; }
      pending.push({ depth: depth, shapes: c.shapes });
    }
    if (!t[3]) depth++;
  }
  svg = out + svg.substring(last);
  return svg.replace(/<clipPath\b([^>]*)>[\s\S]*?<\/clipPath>/g, function (whole, attrs) {
    var c = clips[attrOf(attrs, "id")];
    return c && c.used ? "" : whole;
  });
}

function applyMasks(layers) {
  var masks = {};
  var targets = [];
  for (var i = 0; i < layers.length; i++) {
    var name = api.getNiceName(layers[i]);
    var m = MASK_SHAPE.exec(name);
    if (m) { (masks[m[2]] = masks[m[2]] || []).push({ layer: layers[i], name: m[1] }); continue; }
    var t = MASKED_MARK.exec(name);
    if (t) targets.push({ layer: layers[i], name: t[1], mark: t[2] });
  }
  for (var j = 0; j < targets.length; j++) {
    var target = targets[j];
    api.rename(target.layer, target.name);
    var shapes = masks[target.mark] || [];
    for (var k = 0; k < shapes.length; k++) {
      api.rename(shapes[k].layer, shapes[k].name);
      try {
        api.connect(shapes[k].layer, "id", target.layer, "masks");
      } catch (e) {
        api.set(shapes[k].layer, { hidden: true }); // never leave a white shape showing
        console.log("Division: could not mask " + target.name + ": " + e);
      }
    }
  }
}

// Figma writes each line of multi-line text as its own <tspan> with its own
// y. Cavalry keeps the lines but spaces them by the font's natural line
// height, not Figma's (24 px lines at 16 px came out 21 px apart, #67).
// markLineHeights() puts Figma's line distance on the text's id
// ("Message [lh24]"); applyLineHeights() measures the font's natural line
// distance and sets Cavalry's Line Spacing (extra points per line) to the
// difference.
var LINE_MARK = /^(.*) \[lh(-?[\d.]+)\]$/;

function markLineHeights(svg) {
  return svg.replace(/<text\b([^>]*)>([\s\S]*?)<\/text>/g, function (whole, attrs, inner) {
    var ys = [];
    inner.replace(/<tspan\b([^>]*)>/g, function (t, a) {
      var y = attrOf(a, "y");
      if (y !== null) ys.push(parseFloat(y));
      return t;
    });
    if (ys.length < 2 || !(ys[1] > ys[0])) return whole;
    var mark = " [lh" + Math.round((ys[1] - ys[0]) * 1000) / 1000 + "]";
    var id = attrOf(attrs, "id");
    var open = id === null ? "<text id=\"Text" + mark + "\"" + attrs + ">" :
      "<text" + attrs.replace(/(\sid=")([^"]*)(")/, function (a, pre, v, post) { return pre + v + mark + post; }) + ">";
    return open + inner + "</text>";
  });
}

function textHeight(layer, text) {
  api.set(layer, { "text.text": text });
  return api.getBoundingBox(layer, true).height;
}

function applyLineHeights(layers) {
  for (var i = 0; i < layers.length; i++) {
    var m = LINE_MARK.exec(api.getNiceName(layers[i]));
    if (!m) continue;
    api.rename(layers[i], m[1]);
    if (api.getLayerType(layers[i]) !== "textShape") continue;
    try {
      var text = api.get(layers[i], "text").text;
      // Two lines of "H" less one line of "H" is one line distance.
      var natural = textHeight(layers[i], "H\nH") - textHeight(layers[i], "H");
      api.set(layers[i], { "text.text": text });
      api.set(layers[i], { lineSpacing: Math.round((parseFloat(m[2]) - natural) * 1000) / 1000 });
    } catch (e) {
      console.log("Division: could not set the line spacing of " + m[1] + ": " + e);
    }
  }
}

// Imports SVG text as editable layers in the active comp, with every
// fix-up above applied. Returns every layer the import made. The fidelity
// harness (scripts/fidelity) calls this too, so it measures what designers get.
function importSvg(svg) {
  // Import a fixed-up copy from Cavalry's temp folder; the cache is untouched.
  var importFile = api.getTempFolder() + "/division-place.svg";
  api.writeToFile(importFile, markTextStyles(markLineHeights(markClips(markMasks(drawShadows(hoistTextPositions(svg)))))), true); // true = overwrite last time's copy
  var layers = api.convertSVGToLayers(importFile);
  blurShadows(layers);
  applyTextStyles(layers);
  applyLineHeights(layers);
  applyMasks(layers);
  return layers;
}

function loadSettings() {
  CACHE = null;
  settingsError = "";
  // ui.scriptLocation is the folder holding this script. It is blank when
  // the code is run from the JavaScript Editor instead of the Scripts menu.
  var where = ui.scriptLocation;
  if (!where) {
    settingsError = "Open Division from Window > Scripts so it can find its settings.";
    return;
  }
  var file = trimSlash(forwardSlashes(where)) + "/" + SETTINGS_FILE;
  if (!api.filePathExists(file)) {
    settingsError = "No settings yet. In " + SHELL_NAME + ", from the Division folder, run: " + INSTALL_CMD;
    return;
  }
  var r = parseSettings(api.readFromFile(file), api.getHomeFolder());
  if (r.error) {
    settingsError = r.error + " File: " + file;
    return;
  }
  CACHE = r.cache;
}

// Manifest formats this panel can read. @2 (draft, ADR-0006) adds variables
// and styles as data; its components are the same as @1, so both read alike.
var FORMATS = ["division-manifest@1", "division-manifest@2"];

// "" when the panel can read this manifest, else what to tell the user.
function formatProblem(m) {
  for (var i = 0; i < FORMATS.length; i++) if (m && m.format === FORMATS[i]) return "";
  return "This library was exported in a format this panel doesn't know (" +
    (m && m.format ? m.format : "no format") + "). Update Division (" + INSTALL_CMD + ").";
}

// ---- Remembered panel settings ----------------------------------------
// The search, the page filter and the variant last chosen in each set are
// kept in Cavalry's preferences, so they come back when the panel (or
// Cavalry) is reopened.
var PREF_KEY = "division.panel";

// Pure: keeps only well-formed values from what was stored, so an old or
// hand-edited preference can't break the panel.
function cleanPrefs(raw) {
  var out = { query: "", page: "", picks: {} };
  if (!raw || typeof raw !== "object") return out;
  if (typeof raw.query === "string") out.query = raw.query.substring(0, 200);
  if (typeof raw.page === "string") out.page = raw.page;
  if (raw.picks && typeof raw.picks === "object") {
    for (var k in raw.picks) if (typeof raw.picks[k] === "string") out.picks[k] = raw.picks[k];
  }
  return out;
}

function loadPrefs() {
  // getPreferenceObject logs an error for a missing key, so ask first.
  if (!api.hasPreferenceObject(PREF_KEY)) return cleanPrefs(null);
  try {
    return cleanPrefs(api.getPreferenceObject(PREF_KEY));
  } catch (e) {
    return cleanPrefs(null);
  }
}

var prefs = loadPrefs();
var prefsLoaded = false; // true once the saved search and page are applied

function savePrefs() {
  if (!prefsLoaded) return; // don't overwrite them while the panel starts up
  try {
    api.setPreferenceObject(PREF_KEY, prefs);
  } catch (e) {
    console.log("Division: could not save panel settings: " + e);
  }
}

// Pure: the remembered variant of a card, if it still exists.
function rememberedPick(card, picks) {
  var id = picks[card.key];
  if (!id) return null;
  for (var i = 0; i < card.variants.length; i++) if (card.variants[i].id === id) return card.variants[i];
  return null;
}

// ---- State ------------------------------------------------------------
var manifest = null;
var loadedVersion = 0;

var libraryProblem = ""; // "missing", "unreadable" or "format" when manifest is null

function readManifest() {
  libraryProblem = "";
  if (!CACHE) return null;
  var file = CACHE + "/manifest.json";
  if (!api.filePathExists(file)) { libraryProblem = "missing"; return null; }
  var m;
  try {
    m = JSON.parse(api.readFromFile(file));
  } catch (e) {
    console.log("Division: could not read manifest: " + e);
    libraryProblem = "unreadable";
    return null;
  }
  var problem = formatProblem(m);
  if (problem) {
    settingsError = problem;
    libraryProblem = "format";
    console.log("Division: " + problem);
    return null;
  }
  return m;
}

// ---- What the panel says when there is nothing to show ---------------
// Pure: one line per sentence, so a long message fits a narrow panel.
function sentences(text) {
  return (text || "").split(/(?<=[.:)])\s+(?=[A-Z(])/);
}

// Pure: picks the message for the panel's state. Returns null when the grid
// has something to show, else { title, lines: [short lines], actions:
// ["refresh" | "clearSearch" | "allPages"] }. Lines are kept short because
// Cavalry's labels don't wrap.
function panelMessage(s) {
  if (!s.cache) {
    return { title: "Division isn't set up yet", lines: sentences(s.settingsError), actions: ["refresh"] };
  }
  if (!s.manifest) {
    if (s.problem === "format") {
      return { title: "This library needs a newer Division", lines: sentences(s.settingsError), actions: ["refresh"] };
    }
    if (s.problem === "unreadable") {
      return {
        title: "The library file couldn't be read",
        lines: ["It may still be saving. Click Refresh in a moment.", "If this keeps happening, export again from Figma."],
        actions: ["refresh"],
      };
    }
    return {
      title: "No library yet",
      lines: [
        "1. In " + SHELL_NAME + ", in the Division folder, run:",
        "      npm run bridge",
        "2. In Figma, in your library file, run",
        "      Plugins > Development > Division Exporter",
        "3. Then click Refresh here.",
      ],
      actions: ["refresh"],
    };
  }
  if (!s.total) {
    return {
      title: "This library has no components yet",
      lines: ["Publish components in Figma, export again,", "then click Refresh."],
      actions: ["refresh"],
    };
  }
  if (!s.shown) {
    var where = s.page ? " on the page \u201c" + s.page + "\u201d" : "";
    var actions = [];
    if (s.query) actions.push("clearSearch");
    if (s.page) actions.push("allPages");
    return {
      title: s.query ? "Nothing matches \u201c" + s.query + "\u201d" + where : "Nothing" + where,
      lines: ["Try fewer words, or match one property", "with a search like size=small."],
      actions: actions,
    };
  }
  return null;
}

var ACTION_TEXT = { refresh: "Refresh", clearSearch: "Clear search", allPages: "Show all pages" };

function labelFor(c) {
  if (!c.variant) return c.name;
  var parts = [];
  for (var k in c.variant) parts.push(c.variant[k]);
  return c.name + " / " + parts.join(", ");
}

// ---- Placing a component ---------------------------------------------
function place(c) {
  var svgFile = CACHE + "/" + c.svg;
  if (!api.filePathExists(svgFile)) {
    status.setText("The file for " + labelFor(c) + " is missing. Export again from Figma, then Refresh.");
    return;
  }
  // Converts the SVG straight into editable Cavalry layers in the active comp.
  // It returns EVERY layer it made (nested ones too), and normally wraps them
  // in one root group already. Only top-level layers may be re-parented,
  // otherwise the SVG's own group hierarchy gets flattened.
  var layers = importSvg(api.readFromFile(svgFile));
  var made = {};
  for (var i = 0; i < layers.length; i++) made[layers[i]] = true;
  var roots = [];
  for (var j = 0; j < layers.length; j++) {
    if (!made[api.getParent(layers[j])]) roots.push(layers[j]);
  }

  // One group named after the component, with the library version noted,
  // so designers know where it came from.
  var name = labelFor(c) + "  (v" + manifest.version + ")";
  var group;
  if (roots.length === 1 && api.getLayerType(roots[0]) === "group") {
    group = roots[0];
    api.rename(group, name);
  } else {
    group = api.create("group", name);
    for (var k = 0; k < roots.length; k++) api.parent(roots[k], group);
  }
  // A note on the group of where it came from, written once, here, as part
  // of placing it. Division only ever reads it afterwards (see "Placed
  // copies" below), so the panel can say when Figma has a newer design.
  try {
    api.setUserData(group, PLACED_KEY, placedRecord(c, manifest));
  } catch (e) {
    console.log("Division: could not note the placed component's source: " + e);
  }
  api.select([group]);
  status.setText("Placed " + labelFor(c));
  checkPlaced();
}

// ---- Placed copies -----------------------------------------------------
// Sync stops at placement (ADR-0001): Division never changes a placed copy.
// It may only say, read-only, that Figma has a newer design for some of the
// copies in the open composition, so the designer can decide what to do.
var PLACED_KEY = "division";
var PLACED_NAME = /\s\(v(\d+)\)$/; // "Button / Large  (v7)"
var SCAN_LIMIT = 20000;            // layers looked at, at most, per scan

// Pure: what is noted on a placed group.
function placedRecord(c, m) {
  return { library: m.library, version: m.version, id: c.id, key: c.key, hash: c.hash, label: labelFor(c) };
}

// Pure: a record for a group placed before records existed, from its name
// alone ("Button / Large  (v7)"), or null if the name isn't one of ours.
function recordFromName(name) {
  var m = PLACED_NAME.exec(name || "");
  if (!m) return null;
  return { version: parseInt(m[1], 10), label: name.substring(0, m.index).replace(/\s+$/, "") };
}

// Pure: compares placed copies with the library. Returns { changed: [label],
// gone: [label] }: copies whose design changed in Figma since they were
// placed, and copies whose component is no longer in the library. Copies
// from another library are left out.
function comparePlaced(records, m) {
  var out = { changed: [], gone: [] };
  if (!m || !m.components) return out;
  var byKey = {}, byId = {}, byLabel = {};
  for (var i = 0; i < m.components.length; i++) {
    var c = m.components[i];
    if (c.key) byKey[c.key] = c;
    if (c.id) byId[c.id] = c;
    byLabel[labelFor(c)] = c;
  }
  for (var j = 0; j < records.length; j++) {
    var r = records[j];
    if (r.library && r.library !== m.library) continue;
    var found = (r.key && byKey[r.key]) || (r.id && byId[r.id]) || byLabel[r.label];
    if (!found) {
      out.gone.push(r.label);
    } else if (r.hash && found.hash) {
      if (r.hash !== found.hash) out.changed.push(r.label);
    } else if (found.changedInVersion > r.version) {
      out.changed.push(r.label);
    }
  }
  return out;
}

// Pure: the panel's line about placed copies, or "".
function placedNote(cmp) {
  var parts = [];
  var n = cmp.changed.length;
  if (n) parts.push(n === 1 ? "1 placed component has a newer design in Figma." : n + " placed components have a newer design in Figma.");
  var g = cmp.gone.length;
  if (g) parts.push(g === 1 ? "1 placed component is no longer in the library." : g + " placed components are no longer in the library.");
  return parts.join(" ");
}

// Pure: the tooltip naming them.
function placedTip(cmp) {
  var lines = [];
  if (cmp.changed.length) lines.push("Newer in Figma: " + cmp.changed.join(", "));
  if (cmp.gone.length) lines.push("Not in the library: " + cmp.gone.join(", "));
  if (lines.length) lines.push("Your copies are unchanged. To use the new design, add it again.");
  return lines.join("\n");
}

// Reads (never changes) the open composition: every group Division placed,
// wherever it sits. Inside a placed group it doesn't look further.
function scanPlaced() {
  var records = [];
  var comp;
  try {
    comp = api.getActiveComp();
  } catch (e) {
    return records;
  }
  if (!comp) return records;
  var stack = api.getChildren(comp).slice();
  var seen = 0;
  while (stack.length && seen < SCAN_LIMIT) {
    var id = stack.pop();
    seen++;
    var rec = null;
    if (api.hasUserDataKey(id, PLACED_KEY)) {
      rec = api.getUserDataKey(id, PLACED_KEY);
    } else if (api.getLayerType(id) === "group") {
      rec = recordFromName(api.getNiceName(id));
    }
    if (rec && typeof rec === "object" && typeof rec.version === "number") {
      records.push(rec);
      continue;
    }
    var kids = api.getChildren(id);
    for (var i = 0; kids && i < kids.length; i++) stack.push(kids[i]);
  }
  return records;
}

function checkPlaced() {
  var cmp = { changed: [], gone: [] };
  try {
    if (manifest) cmp = comparePlaced(scanPlaced(), manifest);
  } catch (e) {
    console.log("Division: could not look at placed components: " + e);
  }
  var note = placedNote(cmp);
  placedLabel.setText(note);
  placedLabel.setToolTip(placedTip(cmp));
  placedLabel.setHidden(!note);
  placedShown = !!note;
  drawTick(); // the strip must give the note its room
}

// ---- UI ---------------------------------------------------------------
ui.setTitle("Division");
ui.setMinimumWidth(280); // room for the library name beside Refresh
ui.setMinimumHeight(420);

var libLabel = new ui.Label("No library yet");

var search = new ui.LineEdit();
search.setPlaceholder("Search");
search.setToolTip("Search by name or property, e.g. button large or size=small");
var refreshBtn = new ui.Button("Refresh");
// Library name on the left, Refresh on the right; search gets its own row.
var header = new ui.HLayout();
// A Label beside a stretch gets squeezed and wraps, so it gets a fixed width
// that still leaves room for Refresh at the panel's minimum width.
libLabel.setFixedWidth(185);
header.add(libLabel);
header.addStretch();
header.add(refreshBtn);

// Which Figma page to show. Its own row: the panel is often narrow.
var ALL_PAGES = "All pages";
var pageDrop = new ui.DropDown();
pageDrop.addEntry(ALL_PAGES);
var pageList = []; // the pages now in pageDrop, after "All pages"

// The list: one column of cards inside a ScrollView so a long library
// scrolls. A set's card opens its variant dropdowns right under it, so the
// list must be a single column (a FlowLayout row would stretch around it).
// A fresh layout is made for every render inside a VLayout, whose clear()
// deletes what it holds (FlowLayout.clear() left old cards painted).
var gridHolder = new ui.VLayout();
var grid = null;
var scroll = new ui.ScrollView();
scroll.setLayout(gridHolder);

function newGrid() {
  gridHolder.clear();
  openEntry = null; // its card is gone
  grid = new ui.VLayout();
  grid.setSpaceBetween(10);
  gridHolder.add(grid);
  gridHolder.addStretch();
}
newGrid();
var moreBtn = new ui.Button("Show more");
moreBtn.setHidden(true);
var moreShown = false;
// The tick strip has a fixed height, so it must shrink when the button shows,
// or it pushes the status line out of the bottom of the panel.
function setMoreShown(on) {
  moreBtn.setHidden(!on);
  if (on === moreShown) return;
  moreShown = on;
  drawTick();
}
var status = new ui.Label("");
// Read-only note about placed copies that Figma has since changed.
var placedLabel = new ui.Label("");
placedLabel.setHidden(true);
var placedShown = false;

// Shown instead of the grid when there's nothing to show: a title, a few
// short lines on what to do next, and a button or two.
var msgTitle = new ui.Label("");
msgTitle.setFontSize(14);
var msgLines = new ui.VLayout();
var msgButtons = new ui.HLayout();
var msgCol = new ui.VLayout();
msgCol.add(msgTitle);
msgCol.add(msgLines);
msgCol.add(msgButtons);
msgCol.addStretch(); // the message takes the grid's space, top-aligned
var msgBox = new ui.Container();
msgBox.setLayout(msgCol);
msgBox.setHidden(true);

ui.add(header);
ui.add(search);
ui.add(pageDrop);
// A ScrollView can't be hidden itself, so it sits in a Container that can.
// Beside the list: a thin strip with a tick where the open card sits in the
// whole list (see "Tick strip" below).
var tickStrip = new ui.Draw();
var gridCol = new ui.HLayout();
gridCol.setSpaceBetween(2);
gridCol.add(scroll);
gridCol.add(tickStrip);
var gridBox = new ui.Container();
gridBox.setLayout(gridCol);

ui.add(msgBox);
ui.add(gridBox);
ui.add(moreBtn);
ui.add(status);
ui.add(placedLabel);

// ---- Component sets ---------------------------------------------------
// The grid shows one card per component set, like Figma's Assets panel.

// Pure: splits a slash-separated Figma name into its folder and leaf:
// "Icon / Arrow Right" -> { folder: "Icon", leaf: "Arrow Right" }, or null
// when the name has no folder.
function splitFolder(name) {
  var at = name.lastIndexOf("/");
  if (at === -1) return null;
  var folder = name.substring(0, at).replace(/^\s+|\s+$/g, "");
  var leaf = name.substring(at + 1).replace(/^\s+|\s+$/g, "");
  return folder && leaf ? { folder: folder, leaf: leaf } : null;
}

// Pure: a standalone component in a folder, dressed as a variant of a set
// named after the folder, so the picker treats a folder of icons like a
// component set: "Icon / Camera" -> set "Icon", variant { Icon: "Camera" }.
// The property is named after the folder's last part. The manifest's own
// object is left untouched; placement reads svg/thumb as before.
function asFolderVariant(c, f) {
  var copy = {};
  for (var k in c) copy[k] = c[k];
  var parts = f.folder.split("/");
  var prop = parts[parts.length - 1].replace(/^\s+|\s+$/g, "") || f.folder;
  copy.name = f.folder;
  copy.set = f.folder;
  copy.variant = {};
  copy.variant[prop] = f.leaf;
  copy.fromFolder = true;
  return copy;
}

// Pure: groups the manifest's components into cards, in manifest order.
// Each card is { key, name, page, variants: [component], props: { Size:
// ["Small", "Large"] } }. A component set is one card. Standalone components
// named "Folder / Name" are one card per folder (when a page has two or more
// in that folder), with the names as the choices. Any other component is a
// card of one.
function groupBySet(components) {
  // How many standalone components share each page + folder.
  var folderCount = {};
  for (var n = 0; n < components.length; n++) {
    var f0 = !components[n].set && splitFolder(components[n].name);
    if (f0) {
      var fk = components[n].page + "/" + f0.folder;
      folderCount[fk] = (folderCount[fk] || 0) + 1;
    }
  }
  var cards = [];
  var byKey = {};
  for (var i = 0; i < components.length; i++) {
    var c = components[i];
    var key;
    var f = !c.set && splitFolder(c.name);
    if (f && folderCount[c.page + "/" + f.folder] > 1) {
      key = "folder:" + c.page + "/" + f.folder;
      c = asFolderVariant(c, f);
    } else {
      key = c.set ? "set:" + c.page + "/" + c.set : "one:" + (c.id || i);
    }
    var card = byKey[key];
    if (!card) {
      card = { key: key, name: c.set || c.name, page: c.page, variants: [], props: {} };
      byKey[key] = card;
      cards.push(card);
    }
    card.variants.push(c);
    if (c.set && c.variant) {
      for (var k in c.variant) {
        var vals = card.props[k] || (card.props[k] = []);
        if (vals.indexOf(c.variant[k]) === -1) vals.push(c.variant[k]);
      }
    }
  }
  return cards;
}

function isSet(card) {
  return card.variants.length > 1 || !!card.variants[0].set;
}

// Pure: the variant to show when the picker asks for `wanted` (a full set of
// property values) after the user changed property `changed`. An exact match
// wins; otherwise the variant that keeps the value just chosen and matches
// the most other properties (the first one, on a tie).
function closestVariant(variants, wanted, changed) {
  var best = null;
  var bestScore = -1;
  for (var i = 0; i < variants.length; i++) {
    var v = variants[i].variant || {};
    if (changed && v[changed] !== wanted[changed]) continue;
    var score = 0;
    for (var k in wanted) if (v[k] === wanted[k]) score++;
    if (score > bestScore) { best = variants[i]; bestScore = score; }
  }
  return best || variants[0];
}

// ---- Search and page filter ------------------------------------------
// Pure: splits a search into words and property=value pairs.
//   "button large"      every word must appear somewhere (name, page,
//                       property names or values)
//   "size=large"        a property whose name contains "size" and whose value
//                       starts with "large" (":" works too: "size:large")
function parseQuery(text) {
  var parts = (text || "").toLowerCase().split(/\s+/);
  var q = { words: [], props: [] };
  for (var i = 0; i < parts.length; i++) {
    var t = parts[i];
    if (!t) continue;
    var m = /^([^=:]+)[=:](.*)$/.exec(t);
    if (m) q.props.push({ key: m[1], value: m[2] });
    else q.words.push(t);
  }
  return q;
}

function squash(s) {
  return String(s).toLowerCase().replace(/\s+/g, "");
}

// Pure: does one component match a parsed query?
function variantMatches(c, q) {
  var hay = (c.name + " " + (c.set || "") + " " + c.page).toLowerCase();
  var v = c.variant || {};
  for (var k in v) hay += " " + k.toLowerCase() + " " + String(v[k]).toLowerCase();
  for (var i = 0; i < q.words.length; i++) if (hay.indexOf(q.words[i]) === -1) return false;
  for (var j = 0; j < q.props.length; j++) {
    var want = q.props[j];
    var ok = false;
    for (var key in v) {
      if (squash(key).indexOf(squash(want.key)) !== -1 && squash(v[key]).indexOf(squash(want.value)) === 0) { ok = true; break; }
    }
    if (!ok) return false;
  }
  return true;
}

// Pure: the first variant of a card that matches the query, or null.
function firstMatch(card, q) {
  for (var i = 0; i < card.variants.length; i++) if (variantMatches(card.variants[i], q)) return card.variants[i];
  return null;
}

function isEmptyQuery(q) {
  return !q.words.length && !q.props.length;
}

// Pure: the cards on `page` ("" for all pages) that match the search, in
// manifest order. A set matches when any of its variants does.
function matching(cards, query, page) {
  var q = parseQuery(query);
  var out = [];
  for (var i = 0; i < cards.length; i++) {
    if (page && cards[i].page !== page) continue;
    if (isEmptyQuery(q) || firstMatch(cards[i], q)) out.push(cards[i]);
  }
  return out;
}

// Pure: the library's pages, in manifest order, without repeats.
function pagesOf(components) {
  var out = [];
  for (var i = 0; i < components.length; i++) if (out.indexOf(components[i].page) === -1) out.push(components[i].page);
  return out;
}

// ---- Lazy loading -----------------------------------------------------
// Pure: how far the grid should fill, given how many match and how many
// pages have been asked for.
function pageLimit(total, pages) {
  return Math.min(total, Math.max(1, pages) * PAGE);
}

// Pure: a short caption, so a long name doesn't widen its card.
function shortName(s, max) {
  return s.length <= max ? s : s.substring(0, max - 1) + "\u2026";
}

var cards = [];     // the library grouped into cards (groupBySet)
var shown = [];     // cards that match the current search
var built = 0;      // cards built so far
var pages = 1;      // pages asked for ("Show more" adds one)
var timerBusy = false;
var missingThumbs = 0; // cards built whose thumbnail file is missing
var notice = "";    // a one-off message (e.g. what Refresh did) shown before the count

// Pure: the last part of a slash-separated Figma name ("Icon / Arrow" ->
// "Arrow"), as Figma's Assets panel shows it.
function leafName(name) {
  var parts = name.split("/");
  var leaf = parts[parts.length - 1].replace(/^\s+|\s+$/g, "");
  return leaf || name;
}

// Pure: a caption on at most two lines of about max characters, broken at a
// space, so "Segmented Control" shows in full instead of "Segmented C…".
function wrapCaption(s, max) {
  if (s.length <= max) return s;
  var cut = s.lastIndexOf(" ", max);
  if (cut <= 0) return shortName(s, max);
  return s.substring(0, cut) + "\n" + shortName(s.substring(cut + 1), max);
}

// Pure: the caption and tooltip of a card.
function cardText(card) {
  if (!isSet(card)) {
    return { caption: wrapCaption(leafName(card.name), CAPTION), tip: labelFor(card.variants[0]) + "\nClick to open, then Add to comp" };
  }
  var n = card.variants.length;
  return {
    caption: wrapCaption(leafName(card.name), CAPTION),
    tip: card.variants[0].fromFolder
      ? card.name + ": " + n + " components\nClick to choose one"
      : card.name + ": " + n + (n === 1 ? " variant" : " variants") + "\nClick to choose a variant",
  };
}

// ---- Thumbnails ------------------------------------------------------
// The exporter writes a component's thumbnail to the same path every time;
// only the picture inside changes. Cavalry keeps pictures it has loaded by
// path, so after a re-export a card could keep showing the old one until
// Cavalry restarts. So the panel shows a copy, in Cavalry's temp folder,
// whose name includes the component's hash: a new design means a new name,
// which Cavalry has never loaded. The cache itself is never changed.

// Pure: the copy's file name, e.g. "assets/button/icon-button-43_9.png" +
// "ccc9b09f" -> "assets-button-icon-button-43_9-ccc9b09f.png". "" when there
// is no hash to tell versions apart.
function thumbCopyName(thumb, hash) {
  if (!thumb || !hash) return "";
  var base = thumb.replace(/\.png$/i, "").replace(/[^A-Za-z0-9_.-]+/g, "-");
  return base + "-" + hash + ".png";
}

var thumbFolder = null; // resolved on first use

function thumbPath(c) {
  var original = CACHE + "/" + c.thumb;
  var name = thumbCopyName(c.thumb, c.hash);
  if (!name) return original;
  try {
    if (!thumbFolder) thumbFolder = api.getTempFolder() + "/division-thumbs";
    var copy = thumbFolder + "/" + name;
    if (api.filePathExists(copy)) return copy;
    if (api.filePathExists(original) && api.copyFilePath(original, copy)) return copy;
  } catch (e) {
    console.log("Division: could not copy thumbnail " + c.thumb + ": " + e);
  }
  return original;
}

// Pure: the size to draw a picture of w x h so it fits maxW x maxH without
// stretching. Thumbnails keep the component's shape (the exporter makes
// them a fixed height), so a wide button stays wide and an icon square.
function fitBox(w, h, maxW, maxH) {
  if (!(w > 0) || !(h > 0)) return { w: maxH, h: maxH };
  var k = Math.min(maxW / w, maxH / h);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

function setFace(thumb, c) {
  var size = fitBox(c.width, c.height, CARD_W, CARD_H);
  thumb.setImage(thumbPath(c));
  thumb.setImageSize(size.w, size.h);
}

// How a card behaves, like an accordion:
// - nothing is open: the user browses the list;
// - clicking a card opens it (only one card is open at a time): a set shows
//   its variant dropdowns, and its picture follows the chosen variant;
// - "Add to comp" under the open card places the chosen variant;
// - clicking the open card again closes it.
// Script UIs get no key events, so Escape can't close a card.
function makeCard(card, index) {
  var text = cardText(card);
  // Show the variant the search found, so "size=large" shows a large one.
  var q = parseQuery(search.getText());
  var face = (!isEmptyQuery(q) && firstMatch(card, q)) || rememberedPick(card, prefs.picks) || card.variants[0];
  if (!api.filePathExists(CACHE + "/" + face.thumb)) missingThumbs++;
  var col = new ui.VLayout();
  col.setSpaceBetween(4);
  var thumb = new ui.ImageButton(thumbPath(face));
  var size = fitBox(face.width, face.height, CARD_W, CARD_H);
  thumb.setImageSize(size.w, size.h);
  thumb.setFixedHeight(CARD_H + 12);
  thumb.setToolTip(text.tip);
  var name = new ui.Label(text.caption);
  var props = new ui.VLayout();
  var drawer = new ui.Container(); // the dropdowns, shown while open
  drawer.setLayout(props);
  drawer.setHidden(true);
  col.add(thumb);
  col.add(name);
  col.add(drawer);
  var box = new ui.Container();
  box.setLayout(col);
  box.setRadius(6, 6, 6, 6);
  var entry = { card: card, face: face, thumb: thumb, props: props, drawer: drawer, box: box, index: index };
  thumb.onClick = function () { clickCard(entry); };
  return box;
}

function clickCard(entry) {
  if (openEntry === entry) closeCard();
  else openCard(entry);
}

function addToComp() {
  if (pickVariant) place(pickVariant);
}

var openEntry = null;   // the card whose dropdowns are open
var pickVariant = null; // its chosen variant
var pickDrops = {};     // property name -> DropDown
var pickSyncing = false;

function showPick(c) {
  pickVariant = c;
  var card = openEntry.card;
  if (isSet(card) && c.id && prefs.picks[card.key] !== c.id) {
    prefs.picks[card.key] = c.id;
    savePrefs();
  }
  pickSyncing = true; // setting the dropdowns below must not re-pick
  for (var k in pickDrops) pickDrops[k].setText(c.variant ? c.variant[k] : "");
  pickSyncing = false;
  openEntry.face = c;
  setFace(openEntry.thumb, c);
  openEntry.thumb.setToolTip(labelFor(c) + "\nClick to close");
}

function onPropChanged(prop) {
  if (pickSyncing || !openEntry) return;
  var wanted = {};
  for (var k in pickDrops) wanted[k] = pickDrops[k].getText();
  showPick(closestVariant(openEntry.card.variants, wanted, prop));
}

function openCard(entry) {
  closeCard();
  openEntry = entry;
  pickDrops = {};
  var card = entry.card;
  for (var prop in card.props) {
    var row = new ui.HLayout();
    var label = new ui.Label(prop);
    label.setFixedWidth(80);
    var drop = new ui.DropDown();
    var vals = card.props[prop];
    for (var i = 0; i < vals.length; i++) drop.addEntry(vals[i]);
    drop.onValueChanged = (function (p) { return function () { onPropChanged(p); }; })(prop);
    row.add(label);
    row.add(drop);
    entry.props.add(row);
    pickDrops[prop] = drop;
  }
  var addBtn = new ui.Button("Add to comp");
  addBtn.setToolTip("Place the chosen component in the active composition");
  addBtn.onClick = addToComp;
  entry.props.add(addBtn);
  entry.addBtn = addBtn;
  entry.drawer.setHidden(false);
  highlight(entry.box, true);
  drawTick();
  showPick(entry.face || card.variants[0]);
}

// The open card gets a focus ring in Cavalry's accent colour and a faint
// tint, so it's clear which card the dropdowns and Add to comp belong to.
var RING_WIDTH = 2;
var ringColors = null;
function cardColors() {
  if (!ringColors) {
    // plain: fully transparent (#AARRGGBB), so a closed card shows the
    // panel behind it again, like a card that was never opened.
    ringColors = { ring: "#4f8cff", tint: "#2f3440", plain: "#00000000" }; // fallbacks
    try {
      ringColors.ring = ui.getThemeColor("Accent1") || ringColors.ring;
      ringColors.tint = ui.getThemeColor("Midlight") || ringColors.tint;

    } catch (e) { /* older Cavalry: keep the fallbacks */ }
  }
  return ringColors;
}
function highlight(box, on) {
  var c = cardColors();
  if (on) {
    box.setBorder(c.ring, RING_WIDTH);
    box.setBackgroundColor(c.tint);
  } else {
    box.setBorder();
    box.setBackgroundColor(c.plain);
  }
}

function closeCard() {
  if (openEntry) {
    openEntry.props.clear();
    openEntry.drawer.setHidden(true);
    highlight(openEntry.box, false);
    openEntry.thumb.setToolTip(cardText(openEntry.card).tip);
  }
  openEntry = null;
  pickVariant = null;
  pickDrops = {};
  drawTick();
}

// ---- Tick strip --------------------------------------------------------
// Cavalry script UIs can't read or move a ScrollView's position, nor draw on
// its scroll bar. So a strip beside the list shows where the open card sits
// in the whole list, like the marks in a code editor's scroll bar: a tick a
// third of the way down means the card is a third of the way down the list.
// Card heights are known because the panel sets them; the numbers below were
// measured in Cavalry 2.x on macOS (#53).
var TICK_W = 6;           // strip width
var TICK_MIN = 4;         // shortest tick, so a long list still shows one
var CARD_PITCH = 160;     // a closed card plus the gap below it
var CAPTION_LINE = 16;    // each extra caption line
var OPEN_BASE = 29;       // an open card's Add to comp button and padding
var OPEN_ROW = 26;        // each variant dropdown row
var MORE_BUTTON = 28;     // the "Show N more" button under the list, when it shows (#59)
var LIST_CHROME = 102;    // ui.size().height outside the list (header, search, page menu, status),
                          // with 2px to spare so the strip never makes the panel taller
var PLACED_LINE = 22;      // the note about placed copies, when it shows

// Pure: how tall a card is in the list, open or closed.
function cardHeight(card, open) {
  var lines = cardText(card).caption.split("\n").length;
  var h = CARD_PITCH + (lines - 1) * CAPTION_LINE;
  if (open) h += OPEN_BASE + OPEN_ROW * Object.keys(card.props).length;
  return h;
}

// Pure: the tick for the card at openIndex among cards whose heights are
// given, in a strip viewH tall. null when there's nothing to mark: no card
// open, or the whole list fits so there's no scrolling.
function tickSpot(heights, openIndex, viewH) {
  if (openIndex < 0 || openIndex >= heights.length || !(viewH > 0)) return null;
  var total = 0, top = 0;
  for (var i = 0; i < heights.length; i++) {
    if (i === openIndex) top = total;
    total += heights[i];
  }
  if (total <= viewH) return null;
  var y = Math.round(top / total * viewH);
  var h = Math.max(TICK_MIN, Math.round(heights[openIndex] / total * viewH));
  return { y: Math.min(y, viewH - h), h: h };
}

function listHeight() {
  try {
    var size = ui.size();
    var h = size.height !== undefined ? size.height : size.y;
    return Math.max(0, Math.round(h - LIST_CHROME - (moreShown ? MORE_BUTTON : 0) - (placedShown ? PLACED_LINE : 0)));
  } catch (e) {
    return 0;
  }
}

function drawTick() {
  var viewH = listHeight();
  tickStrip.clearPaths();
  tickStrip.setSize(TICK_W, Math.max(1, viewH));
  var spot = null;
  if (openEntry) {
    var heights = [];
    for (var i = 0; i < built; i++) heights.push(cardHeight(shown[i], shown[i] === openEntry.card));
    spot = tickSpot(heights, openEntry.index, viewH);
  }
  if (spot) {
    // Draw's y axis points up from the bottom (Cavalry's convention), so
    // flip: a card near the top of the list gets a tick near the top.
    var top = viewH - spot.y, bottom = viewH - spot.y - spot.h;
    var r = new cavalry.Path();
    r.moveTo(0, top);
    r.lineTo(TICK_W, top);
    r.lineTo(TICK_W, bottom);
    r.lineTo(0, bottom);
    r.close();
    tickStrip.addPath(r.toObject(), { color: cardColors().ring });
  }
  tickStrip.redraw();
}

ui.onResize = drawTick;

function countText() {
  var limit = pageLimit(shown.length, pages);
  var waiting = updateNote(loadedVersion, newerVersion);
  if (waiting) return waiting; // the most useful thing to say until Refresh
  var pre = notice ? notice + " " : "";
  if (built < limit) return pre + "Loading " + built + " of " + limit + "\u2026";
  var text = pre + built + " of " + cards.length + " shown";
  if (missingThumbs) text += ". " + missingThumbs + (missingThumbs === 1 ? " picture is" : " pictures are") + " missing: export again from Figma";
  return text;
}

// Builds the next few cards, then hands back to Cavalry until the timer
// fires again. Returns true while there is more to build.
function buildBatch() {
  var limit = pageLimit(shown.length, pages);
  var stop = Math.min(limit, built + BATCH);
  for (; built < stop; built++) grid.add(makeCard(shown[built], built));
  status.setText(countText());
  drawTick();
  var left = shown.length - built;
  setMoreShown(!(built < limit || left <= 0));
  if (left > 0) moreBtn.setText("Show " + Math.min(left, PAGE) + " more");
  return built < limit;
}

function Ticker() {
  this.onTimeout = function () {
    if (!buildBatch()) { timer.stop(); timerBusy = false; }
  };
}
var timer = new api.Timer(new Ticker());
timer.setInterval(BATCH_MS);
timer.setRepeating(true);

function startBuilding() {
  if (buildBatch() && !timerBusy) { timerBusy = true; timer.start(); }
}

moreBtn.onClick = function () {
  pages++;
  startBuilding();
};

// Refills the page dropdown when the library's pages change, keeping the
// chosen page if it still exists.
function syncPages(pages) {
  if (pages.join("\n") === pageList.join("\n")) return;
  // On the first fill, bring back the page saved last session.
  var keep = prefsLoaded ? pageDrop.getText() : prefs.page;
  pageSyncing = true;
  pageDrop.clear();
  pageDrop.addEntry(ALL_PAGES);
  for (var i = 0; i < pages.length; i++) pageDrop.addEntry(pages[i]);
  pageList = pages.slice();
  pageDrop.setText(pages.indexOf(keep) !== -1 ? keep : ALL_PAGES);
  pageSyncing = false;
}
var pageSyncing = false;

function currentPage() {
  var t = pageDrop.getText();
  return t === ALL_PAGES ? "" : t;
}

pageDrop.onValueChanged = function () { if (!pageSyncing) render(); };

function doAction(action) {
  if (action === "refresh") refresh();
  else if (action === "clearSearch") { search.setText(""); render(); }
  else if (action === "allPages") { pageDrop.setText(ALL_PAGES); render(); }
}

// Shows `m` (from panelMessage) in place of the grid, or hides it if null.
function showMessage(m) {
  msgLines.clear();
  msgButtons.clear();
  msgBox.setHidden(!m);
  gridBox.setHidden(!!m);
  if (!m) return;
  msgTitle.setText(m.title);
  for (var i = 0; i < m.lines.length; i++) if (m.lines[i]) msgLines.add(new ui.Label(m.lines[i]));
  for (var j = 0; j < m.actions.length; j++) {
    var b = new ui.Button(ACTION_TEXT[m.actions[j]]);
    b.onClick = (function (a) { return function () { doAction(a); }; })(m.actions[j]);
    msgButtons.add(b);
  }
  msgButtons.addStretch();
}

function render(message) {
  notice = typeof message === "string" ? message : "";
  if (prefsLoaded) {
    prefs.query = search.getText() || "";
    prefs.page = currentPage();
    savePrefs();
  }
  closeCard();
  newGrid(); // drops every card
  cards = manifest ? groupBySet(manifest.components) : [];
  shown = [];
  built = 0;
  pages = 1;
  missingThumbs = 0;
  setMoreShown(false);
  if (manifest) syncPages(pagesOf(manifest.components));
  shown = matching(cards, search.getText(), currentPage());
  var m = panelMessage({
    cache: CACHE, settingsError: settingsError, problem: libraryProblem, manifest: manifest,
    total: cards.length, shown: shown.length, query: search.getText() || "", page: currentPage(),
  });
  libLabel.setText(!CACHE ? "Division" : manifest ? manifest.library + "  \u00b7  v" + manifest.version : "No library yet");
  showMessage(m);
  if (!manifest) { status.setText(""); return; }
  if (m) { status.setText(notice); return; }
  startBuilding();
  return countText();
}

// What the status line says after Refresh, so a click always shows a result
// even when nothing changed. Pure, so it can be tested.
function refreshMessage(before, after) {
  if (!after) return "";
  if (!before) return "Loaded library v" + after + ".";
  if (before === after) return "Library is up to date (v" + after + ").";
  return "Updated library from v" + before + " to v" + after + ".";
}

// ---- Noticing a newer export ------------------------------------------
// While the panel is open, a timer looks at the manifest's modified time
// every few seconds. Only when the time changes is the file read, to see
// whether Figma exported a newer version. The list is not rebuilt by itself
// (that would close the open card and lose its picks): the status line asks
// for a Refresh instead. When no library is loaded yet there is nothing to
// lose, so the panel loads the new one straight away.
var WATCH_MS = 3000;
var watchedTime = 0; // modified time of the manifest last looked at
var newerVersion = 0; // a newer version waiting for Refresh, or 0

// Pure: what the status line says about a newer export, or "".
function updateNote(loaded, found) {
  if (!loaded || !(found > loaded)) return "";
  return "Figma exported v" + found + ". Click Refresh to load it.";
}

function manifestTime() {
  if (!CACHE) return 0;
  var file = CACHE + "/manifest.json";
  // getFileModifiedDate logs an error for a missing file, so ask first.
  if (!api.filePathExists(file)) return 0;
  try {
    return api.getFileModifiedDate(file) || 0;
  } catch (e) {
    return 0;
  }
}

function checkForUpdate() {
  var t = manifestTime();
  if (!t || t === watchedTime) return;
  watchedTime = t;
  if (!manifest) {
    if (!openEntry) refresh();
    return;
  }
  var found = 0;
  try {
    var m = JSON.parse(api.readFromFile(CACHE + "/manifest.json"));
    if (!formatProblem(m) && typeof m.version === "number") found = m.version;
  } catch (e) {
    return; // half-written or broken: look again when it changes
  }
  if (found > loadedVersion && found !== newerVersion) {
    newerVersion = found;
    if (built >= pageLimit(shown.length, pages)) status.setText(countText());
  }
}

function Watcher() {
  this.onTimeout = checkForUpdate;
}
var watcher = new api.Timer(new Watcher());
watcher.setInterval(WATCH_MS);
watcher.setRepeating(true);

function refresh() {
  loadSettings(); // re-read, so fixing settings.json only needs a Refresh
  watchedTime = manifestTime();
  newerVersion = 0;
  var before = loadedVersion;
  var next = readManifest();
  if (next && next.version !== loadedVersion) {
    manifest = next;
    loadedVersion = next.version;
  } else if (!next) {
    manifest = null;
    loadedVersion = 0;
  }
  // Refresh reloads the library, not Division's own code: after installing
  // a new Division.js, close and reopen the panel.
  render(manifest ? refreshMessage(before, loadedVersion) : "");
  checkPlaced(); // the comp may have changed too: Refresh looks again
}

refreshBtn.onClick = refresh;
search.onValueChanged = function () { render(); }; // LineEdit has no onTextChanged

ui.onClose = function () {
  watcher.stop();
  savePrefs();
};

search.setText(prefs.query); // safe before refresh: nothing is saved until prefsLoaded
refresh();
prefsLoaded = true;
watcher.start();
ui.show();
