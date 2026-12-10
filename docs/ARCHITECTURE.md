# Division: Architecture

| | |
| --- | --- |
| **Owner** | John |
| **Last updated** | 2026-12-07 |
| **Decisions** | [ADR index](adr/README.md) |

## 1. System context

```
┌──────────────────── Designer's computer ─────────────────────┐
│                                                              │
│  Figma desktop app                                           │
│   └─ figma-plugin/  "Division Exporter"                      │
│        │  POST http://127.0.0.1:7777/export  (JSON)          │
│        ▼                                                     │
│  bridge/server.mjs   Node 18+, zero dependencies             │
│        │  atomic writes, inside cache/ only                  │
│        ▼                                                     │
│  cache/   manifest.json · assets/ · history/                 │
│        │  read-only                                          │
│        ▼                                                     │
│  Cavalry                                                     │
│   └─ cavalry-panel/Division.js   UI script (the panel)       │
└──────────────────────────────────────────────────────────────┘
```

Nothing leaves the machine. The plugin and the panel never talk to each other; they meet only at the cache ([ADR-0002](adr/0002-plugin-and-local-bridge.md)).

## 2. Components

| Component | Runtime | Responsibility | Must never |
| --- | --- | --- | --- |
| **Exporter** (`figma-plugin/`) | Figma Plugin API (sandbox + iframe UI) | Find public components, render SVG + PNG, diff by hash, build the manifest, send to bridge. Remember last export in `clientStorage` only after the bridge confirms. | Write to disk (it can't); call external hosts. |
| **Bridge** (`bridge/server.mjs`) | Node 18+, no dependencies | Validate the manifest format, write files atomically, keep manifest history, write `manifest.json` **last**. | Write outside `cache/` (`safeJoin`); listen on anything but loopback. |
| **Cache** (`cache/`) | Filesystem | Single source of truth for the panel. Generated; never committed. | Be hand-edited. |
| **Panel** (`cavalry-panel/Division.js`) | Cavalry script engine (plain JS, no modules, no build) | Read the manifest, group it into cards (component sets, and `Folder / Name` folders, [ADR-0008](adr/0008-slash-named-components-share-a-card.md)), render UI, place components with `api.convertSVGToLayers`. Shows thumbnails from hash-named copies in Cavalry's temp folder ([ADR-0010](adr/0010-hash-named-thumbnail-copies.md)). | Modify layers it did not just create ([ADR-0001](adr/0001-sync-stops-at-placement.md)). |

## 3. Data contract: `division-manifest@1`

The full example lives in the [README](../README.md#manifest-format-division-manifest1). Rules ([ADR-0003](adr/0003-manifest-contract.md)):

- `format` is checked by every reader. A breaking change bumps the number (`@2`), and readers support the previous major for one release.
- Additive, optional fields don't need a bump.
- `version` increases by one per export that changed something. `history/manifest-v{N}.json` keeps each one.
- Asset paths are relative to the cache root and must stay inside it.
- A JSON Schema (`schema/division-manifest-1.schema.json`) is the formal definition; the bridge validates every export against it and tests validate fixtures against it.
- `division-manifest@2` (draft, [ADR-0006](adr/0006-manifest-v2-variables-and-styles.md)) adds `variables` and `styles` as read-only data. The exporter writes it only when its experimental option is on; schema `schema/division-manifest-2.schema.json`.

## 4. Key flows

**Export**

1. Plugin loads all pages, collects `COMPONENT` nodes, skips private names.
2. For each: export SVG, hash it (FNV-1a), and compare it and its manifest entry (name, page, size, paths) with what was sent last time (`planExport` in `code.js`).
3. If nothing changed and "Re-export everything" is off, stop: the version stays the same and nothing is sent.
4. Otherwise bump the version by one and export a 128 px PNG thumbnail for each changed component (all of them when forced).
5. Send in parts (about 8 MB each, so no request nears the bridge's size limit): `POST /export/batch` opens a batch, `POST /export/batch/<id>/files` sends each part into `cache/.staging/<id>/`, `POST /export/batch/<id>/commit` sends the manifest. On an error or Cancel the plugin calls `/cancel`; batches untouched for an hour are swept. The single-request `POST /export { manifest, files }` still works (used by `scripts/load-fixture.mjs`).
6. On commit the bridge moves staged files into `assets/`, then writes `history/manifest-vN.json`, then `manifest.json`. Readers never see a half-written library.
   Last, it deletes asset files that the previous manifest named and the new one doesn't (renamed or deleted components). Nothing else in `assets/` is touched, and history manifests are kept even when the files they name are gone.
7. On success the plugin stores the new hashes.

**Place**

1. User clicks a card to open it (one card is open at a time) and, for a set, picks a variant in its dropdowns ([ADR-0007](adr/0007-card-list-and-add-to-comp.md)).
2. User clicks **Add to comp** under the open card.
3. Panel writes a fixed-up copy of the SVG to Cavalry's temp folder (text positions moved onto `<text>`, drop shadows and focus rings redrawn as shapes; the cached file is untouched) and calls `api.convertSVGToLayers` on it. It returns every created layer, already under one root group at comp centre.
4. Panel renames that root group `Name / Variant (vN)` (or groups top-level roots if there are several), attaches Fast Blur to blurred shadows, and selects it.
5. The group is now plain Cavalry layers. Division keeps no reference to it.

## 5. Cross-cutting concerns

| Concern | Approach |
| --- | --- |
| **Configuration** | The panel reads the cache path from `Division_assets/settings.json` next to the script (written by `scripts/install-panel.sh`). The bridge uses the `DIVISION_CACHE` and `DIVISION_PORT` env vars. Panel search, page and last-picked variants are kept in Cavalry's preferences. |
| **Security** | Loopback only; write guard (`safeJoin`); per-install token and `null`-origin check on every export. See [SECURITY.md](../SECURITY.md). |
| **Errors** | Bridge returns JSON `{ error }` with a 4xx; plugin shows it; panel shows a status line. No silent failures. |
| **Logging** | Bridge logs one line per export to stdout, prefixed `[division]`. Panel uses `console.log` with the same prefix. |
| **Performance** | Incremental export by hash; chunked upload; cards built 12 per timer tick, 60 at a time ("Show more"); manifest read once per Refresh. |
| **Platforms** | macOS first; Windows path handling in M4. |

## 6. Known technical debt

The M1.5 items that were listed here (hard-coded cache path, unauthenticated bridge, dropped oversized requests, 60-row cap) are all fixed. What's left:

| Item | Where | Planned |
| --- | --- | --- |
| Windows paths and install script | `scripts/install-panel.sh`, panel settings | M4 |
| The open-card tick is estimated from measured card heights (no scroll-position API) | `Division.js` (`tickSpot`) | Watch; revisit if Cavalry adds a scroll API |
| Hash-named thumbnail copies pile up in Cavalry's temp folder | `Division.js` (`thumbPath`) | Left to the OS; revisit if it grows |
| `Division.js` is over 1,100 lines, past the ~1,000 ADR-0004 named as the point to revisit a concatenation build | `cavalry-panel/` | Decide in M4 |

## 7. Constraints that shaped the design

- Figma's Variables REST API is Enterprise-only; the Plugin API works on every plan.
- Figma plugins cannot write files, so a local bridge is needed.
- Cavalry UI scripts are plain JS with a limited UI toolkit. Confirmed calls are recorded in [knowledge/cavalry-api.md](knowledge/cavalry-api.md).
