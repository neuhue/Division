// Loads cavalry-panel/Division.js in Node with stand-ins for Cavalry's `api`
// and `ui` (see ADR-0004), so its pure helpers and its UI logic can be tested.
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../../cavalry-panel/Division.js", import.meta.url), "utf8");

// A stand-in widget or layout. It remembers its text, what was added to it
// (add/clear), whether it is hidden, and any callbacks the panel sets on it.
// Every other method is a no-op.
const NOT_HIDEABLE = ["ScrollView", "VLayout", "HLayout", "FlowLayout"];

function widget(kind, arg) {
  const w = { kind, arg, text: "", items: [], hidden: false, entries: [], value: 0 };
  return new Proxy(w, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === "getText") return () => (t.kind === "DropDown" ? t.entries[t.value] || "" : t.text);
      if (k === "setText") return (v) => {
        if (t.kind === "DropDown") { const i = t.entries.indexOf(v); if (i !== -1) t.value = i; } else t.text = v;
      };
      if (k === "add") return (...ws) => { t.items.push(...ws); };
      if (k === "clear") return () => { t.items = []; t.entries = []; t.value = 0; };
      if (k === "setHidden") {
        // Only widgets can be hidden; Cavalry's ScrollView and layouts have no setHidden.
        if (NOT_HIDEABLE.includes(t.kind)) throw new TypeError(t.kind + ".setHidden is not a function");
        return (v) => { t.hidden = v; };
      }
      if (k === "isHidden") return () => t.hidden;
      if (k === "setLayout") return (l) => { t.items = [l]; };
      if (k === "setImage") return (v) => { t.image = v; };
      if (k === "setImageSize") return (w, h) => { t.imageSize = [w, h]; };
      if (k === "setBorder") return (c, w) => { t.border = c === undefined ? null : [c, w]; };
      if (k === "setBackgroundColor") return (c) => { t.bg = c; };
      if (k === "setPlaceholder") return (v) => { t.placeholder = v; };
      if (k === "addEntry") return (e) => { t.entries.push(e); };
      if (k === "getValue") return () => t.value;
      if (k === "setValue") return (v) => { t.value = v; };
      return () => {};
    },
  });
}

export function loadPanel({ files = {}, scriptLocation = "/Scripts", home = "/fake-home/tester", prefs = {}, mtimes = {}, scene = null, platform = "macOS" } = {}) {
  const labels = [];
  const widgets = [];
  const timers = [];
  const copies = [];
  const make = (kind) => function (arg) { const w = widget(kind, arg); widgets.push(w); return w; };
  const ui = {
    scriptLocation,
    getThemeColor: (name) => ({ Accent1: "#accent", Midlight: "#tint", Window: "#window" })[name] || "",
    setTitle() {}, add() {}, addStretch() {}, show() {}, setMinimumWidth() {}, setMinimumHeight() {},
    HLayout: make("HLayout"), VLayout: make("VLayout"), FlowLayout: make("FlowLayout"),
    ScrollView: make("ScrollView"), Container: make("Container"), Button: make("Button"),
    LineEdit: make("LineEdit"), ImageButton: make("ImageButton"), DropDown: make("DropDown"),
    Image: make("Image"),
    Draw: function () {
      const d = { kind: "Draw", paths: [], size: null, redraws: 0,
        clearPaths() { d.paths = []; }, addPath(p, paint) { d.paths.push({ p, paint }); },
        setSize(w, h) { d.size = [w, h]; }, redraw() { d.redraws++; } };
      widgets.push(d);
      return d;
    },
    windowSize: { width: 280, height: 500 },
    size() { return ui.windowSize; },
    Label: function (t) { const w = widget("Label"); w.setText(t); labels.push(w); widgets.push(w); return w; },
  };
  const api = {
    filePathExists: (p) => Object.prototype.hasOwnProperty.call(files, p),
    readFromFile: (p) => files[p],
    getHomeFolder: () => home,
    getPlatform: () => platform,
    // Modified time of a file: from `mtimes` (tests change it to fake a new export), else 1.
    getFileModifiedDate: (p) => (Object.prototype.hasOwnProperty.call(files, p) ? mtimes[p] || 1 : 0),
    // A tiny scene for tests that read the composition: scene.layers is
    // { id: { name, type, children: [ids], data: { key: value } } } and
    // scene.comp the ids at the comp root. Writes are recorded in scene.writes.
    ...(scene ? {
      getActiveComp: () => "comp",
      getChildren: (id) => (id === "comp" ? scene.comp : (scene.layers[id] && scene.layers[id].children) || []),
      hasUserDataKey: (id, k) => !!(scene.layers[id] && scene.layers[id].data && k in scene.layers[id].data),
      getUserDataKey: (id, k) => scene.layers[id].data[k],
      getLayerType: (id) => scene.layers[id].type,
      getNiceName: (id) => scene.layers[id].name,
      setUserData: (id, k, v) => { (scene.writes = scene.writes || []).push([id, k, v]); },
      rename: (id, n) => { (scene.writes = scene.writes || []).push([id, "rename", n]); },
    } : {}),
    getTempFolder: () => "/tmp-cavalry",
    copyFilePath: (from, to) => {
      if (!Object.prototype.hasOwnProperty.call(files, from)) return false;
      files[to] = files[from];
      copies.push([from, to]);
      return true;
    },
    hasPreferenceObject: (k) => Object.prototype.hasOwnProperty.call(prefs, k),
    getPreferenceObject: (k) => prefs[k],
    setPreferenceObject: (k, v) => { prefs[k] = JSON.parse(JSON.stringify(v)); },
    Timer: function (cb) {
      const t = { cb, active: false, start() { t.active = true; }, stop() { t.active = false; }, isActive: () => t.active, setInterval() {}, setRepeating() {} };
      timers.push(t);
      return t;
    },
  };
  // cavalry.Path: records the points so tests can read the tick's rectangle.
  function Path() { this.pts = []; }
  Path.prototype.moveTo = function (x, y) { this.pts.push([x, y]); };
  Path.prototype.lineTo = function (x, y) { this.pts.push([x, y]); };
  Path.prototype.close = function () {};
  Path.prototype.toObject = function () { return { pts: this.pts }; };
  const context = { ui, api, cavalry: { Path }, console: { log() {} } };
  vm.runInNewContext(src, context);
  context.labels = labels.map((l) => l.text);
  context.widgets = widgets;
  context.prefStore = prefs;
  context.copies = copies;
  // The update watcher repeats for as long as the panel is open, so it is
  // fired on its own (runWatcher), not by runTimers.
  const isWatcher = (t) => t.cb && t.cb.constructor && t.cb.constructor.name === "Watcher";
  // Fire every running timer until none is left running (what Cavalry does over time).
  context.runTimers = (max = 10000) => {
    const busy = () => timers.filter((t) => t.active && !isWatcher(t));
    for (let n = 0; n < max && busy().length; n++) {
      for (const t of busy()) t.cb.onTimeout();
    }
  };
  context.runWatcher = () => { for (const t of timers) if (t.active && isWatcher(t)) t.cb.onTimeout(); };
  context.watcherRunning = () => timers.some((t) => t.active && isWatcher(t));
  context.files = files;
  context.mtimes = mtimes;
  return context;
}
