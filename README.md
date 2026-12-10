# Division

**Your Figma component library, inside Cavalry.** Browse, search and place your design system's components into a Cavalry composition as editable layers, and see the library update after every Figma publish.

<!-- TODO(John): record a 10-20 second GIF of a component going from Figma to Cavalry, save it as docs/media/demo.gif, and replace the picture below with:
![Exporting from Figma, then placing a button in Cavalry](docs/media/demo.gif) -->
![Division: browse a Figma design system in Cavalry and place components in a comp](docs/media/Division-poster.png)

[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

## Why

Motion designers in [Cavalry](https://cavalry.scenegroup.co) rebuild, or paste in by hand, components that already exist in their team's Figma library. The copies drift, and there's no way to see what the library offers from inside Cavalry.

Division adds a panel to Cavalry that always shows the current library:

- **Browse** every published component, component set and variant as large cards.
- **Search** by name, page or property (`button large`, `size=small`).
- **Pick a variant** from dropdowns under the card; the picture follows.
- **Add to comp** places it as plain, editable Cavalry layers, ready to animate.
- **Refresh** after a publish in Figma. The panel even notices a newer export by itself.

Placed copies are yours: Division never changes them afterwards ([why](docs/adr/0001-sync-stops-at-placement.md)). It runs entirely on your computer, works on every Figma plan and sends nothing anywhere.

## Requirements

| | |
| --- | --- |
| Cavalry | 2.x, on macOS or Windows |
| Figma | The Figma **desktop app** (to load the exporter plugin). Any plan. |
| Node.js | 18 or newer ([download](https://nodejs.org)), for the small local bridge |
| System | macOS or Windows. Tested day to day on macOS; Windows is covered by CI but not yet tried on a real PC. |

## Install

1. **Download Division.** Get the latest zip from [Releases](../../releases) and unzip it somewhere you'll keep it, such as your Documents folder. (Or clone this repo.)
2. **Install the Cavalry panel.** Open Terminal (Windows: PowerShell) in the Division folder and run:
   - macOS: `scripts/install-panel.sh`
   - Windows: `powershell -ExecutionPolicy Bypass -File scripts\install-panel.ps1`

   Then open the panel in Cavalry from **Window > Scripts > Division**.
3. **Start the bridge.** In the same Terminal window: `node bridge/server.mjs`. Leave it running. The first time, it prints a **bridge token** (`[division] token: …`); copy it.

## Try it in two minutes, without Figma

With the bridge running, open a second Terminal window in the Division folder and run:

```bash
npm run demo
```

This sends the [demo library](fixtures/README.md) (15 made-up components: buttons, tags, toggles, a card, icons and an avatar) through the bridge. Click **Refresh** in the Division panel, open a card, pick a variant and click **Add to comp**.

## Use it with your own Figma library

1. In the Figma desktop app: **Plugins > Development > Import plugin from manifest…** and choose `figma-plugin/manifest.json`.
2. Open your library file and run **Division Exporter**. Paste the bridge token into the *Bridge token* box (first time only) and click **Export to Division**. Components whose names start with `_` or `.` are skipped as private.
3. Click **Refresh** in the Cavalry panel. After you change and re-export the library, only changed components are sent again.

Tips: a component set, or a folder of components named like `Icon / Camera`, shows as one card with a dropdown per property. Text needs the same fonts installed on the Cavalry machine.

## How it works

```
Figma library  ──►  Division Exporter   (Figma plugin: exports changed components as SVG + PNG + manifest)
                        │  POST to localhost only, with a token
                        ▼
                    bridge/server.mjs   (tiny local server: Figma plugins can't write files)
                        │  writes
                        ▼
                    cache/              (manifest.json, assets/, history/)
                        │  read by
                        ▼
                    Division panel      (one plain-JavaScript Cavalry script)
```

The exporter and the panel only meet at a versioned, schema-checked file, [`division-manifest@1`](schema/division-manifest-1.schema.json), so either side can be rewritten on its own ([ADR-0003](docs/adr/0003-manifest-contract.md)). More in [Architecture](docs/ARCHITECTURE.md).

## Built with AI

Division was designed, built and tested by one person directing AI coding agents (Claude Code), in a few days, with no prior engineering team. The repo is meant to show how that work was run, not just the result:

- **Decisions are written down.** Every significant choice is an [Architecture Decision Record](docs/adr/README.md), including the ones that were later replaced (see ADR-0005 → ADR-0007).
- **Work is planned and measured.** A [roadmap](docs/ROADMAP.md) with exit criteria per milestone, a [product spec](docs/PRD.md), and evidence reports: [placement fidelity](docs/reports/2026-12-m4-fidelity.md) (39% → 95% of a real library placing with no visible difference) and [performance](docs/reports/2026-12-m4-performance.md) (first cards in ~30 ms at 1,000 components).
- **Agents work under rules.** [AI workflow](docs/AI_WORKFLOW.md), [CLAUDE.md](CLAUDE.md) and [AGENTS.md](AGENTS.md) say how agents plan, test and open pull requests; a human approves every merge.
- **Every change is reviewed and tested.** One pull request per change, CI on Linux and Windows, 300+ dependency-free tests, and a [changelog](CHANGELOG.md).
- **Facts about the host are verified, not guessed.** [Cavalry API notes](docs/knowledge/cavalry-api.md) record what was confirmed live in Cavalry.

## Project status

Version 1.0 is in progress: all four milestones are built, and a one-week real-use pilot is under way. See the [roadmap](docs/ROADMAP.md) and [changelog](CHANGELOG.md).

## Documentation

| | |
| --- | --- |
| [Roadmap](docs/ROADMAP.md) · [Product requirements](docs/PRD.md) | What's being built and how we know it's done |
| [Architecture](docs/ARCHITECTURE.md) · [ADRs](docs/adr/README.md) | How it works and why |
| [Testing](docs/TESTING.md) · [Release](docs/RELEASE.md) · [Changelog](CHANGELOG.md) | Quality and shipping |
| [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [AI workflow](docs/AI_WORKFLOW.md) | Working on Division |

<details>
<summary>Folder layout</summary>

| Path | What it is |
| --- | --- |
| `figma-plugin/` | Figma development plugin (manifest, code, UI) |
| `bridge/server.mjs` | Local server that writes exports to `cache/` |
| `cavalry-panel/Division.js` | Cavalry UI script (the panel) |
| `scripts/install-panel.sh`, `scripts/install-panel.ps1` | Install the panel into Cavalry (macOS, Windows) |
| `schema/` | JSON Schemas for the manifest (`@1`, draft `@2`) |
| `fixtures/` | Made-up libraries for the demo and tests; `npm run demo` loads one without Figma |
| `test/` | `npm test` suite (no dependencies) |
| `docs/` | Roadmap, PRD, architecture, ADRs, reports |
| `cache/` | Created on first export: `manifest.json`, `assets/`, `history/` (not in git) |

Manual panel install: copy `cavalry-panel/Division.js` to Cavalry's Scripts folder (`~/Library/Application Support/Cavalry/Scripts` on macOS, `%APPDATA%\Cavalry\Scripts` on Windows) and next to it create `Division_assets/settings.json` from `cavalry-panel/Division_assets/settings.example.json`.

</details>

## Manifest format

The exporter and the panel share one file, `manifest.json`. It lists every component with its page, set, variant, size, content hash and asset paths. The formal definition is [`schema/division-manifest-1.schema.json`](schema/division-manifest-1.schema.json); the bridge rejects exports that don't match it, and the tests check every fixture and this example against it.

```json
{
  "format": "division-manifest@1",
  "library": "Fuyu House DS",
  "version": 3,
  "exportedAt": "2026-12-05T21:00:00.000Z",
  "count": 42,
  "components": [
    {
      "id": "12:345",
      "key": "a1b2…",
      "name": "Button",
      "set": "Button",
      "variant": { "Size": "Large", "State": "Default" },
      "page": "Components",
      "svg": "assets/components/button--size-large-state-default-12_345.svg",
      "thumb": "assets/components/button--size-large-state-default-12_345.png",
      "width": 132,
      "height": 44,
      "hash": "9f1c2a7b",
      "changedInVersion": 3
    }
  ]
}
```

A draft [`division-manifest@2`](schema/division-manifest-2.schema.json) adds the library's variables and styles as data when the exporter's experimental option is ticked ([ADR-0006](docs/adr/0006-manifest-v2-variables-and-styles.md)).

## License

[MIT](LICENSE) © 2026 neuhue
