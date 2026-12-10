# Division: Product Requirements (v1)

| | |
| --- | --- |
| **Owner** | John |
| **Status** | Approved for v1. Changes by PR. |
| **Last updated** | 2026-12-07 |
| **Source** | [Project brief](https://claude.ai/artifact/5LeZ3Cv7GJCJkPAQGK1K4e) (original exploration; this PRD supersedes it where they differ) |

## 1. Problem

Motion designers working in Cavalry rebuild, or paste in by hand, components that already exist in their team's Figma design system. Copies drift from the source library, and there is no way to browse what the library offers from inside Cavalry. Existing tools push individual frames from Figma; none offers a browsable, always-current library inside the motion tool.

## 2. Users

| Persona | Need |
| --- | --- |
| **Motion designer** (primary) | Find the right component fast and place it as editable layers, then animate freely. |
| **Design system maintainer** | Publish once in Figma and know motion work uses the current version. |
| **Team lead** | Consistent brand output without policing files. |

## 3. Goals and non-goals

**Goals (v1)**

- G1. Browse every published component, component set and variant from a Cavalry panel.
- G2. Search and filter by name, page and variant property.
- G3. Place a component into the active composition as editable Cavalry layers in one action.
- G4. See library updates after a Figma publish with a single Refresh.
- G5. Work offline, on every Figma plan, with no hosted service.

**Non-goals (v1)** (see [ADR-0001](adr/0001-sync-stops-at-placement.md))

- Updating, relinking or re-syncing components already placed in a composition.
- Applying Figma variables or tokens to placed layers.
- Figma webhooks or any hosted backend.
- After Effects or other hosts.
- OAuth sign-in.

## 4. User stories and acceptance criteria

| ID | Story | Acceptance criteria |
| --- | --- | --- |
| US-1 | As a maintainer, I export my library to Division from Figma. | Running *Division Exporter* writes every non-private component to the cache; the UI shows counts and success or a clear error. |
| US-2 | As a maintainer, re-exporting is fast when little changed. | Only changed components are re-rendered; unchanged assets are not rewritten. |
| US-3 | As a motion designer, I see the library when I open the panel. | Panel shows library name, version and thumbnails within 2 s for 1,000 components. |
| US-4 | As a motion designer, I search for a component. | Results filter as I type; matches name, set, variant values and page. |
| US-5 | As a motion designer, I pick a variant. | A component set (or a folder of `Folder / Name` components) shows as one card; opening the card shows its variant dropdowns under it, and the picture follows the choice. |
| US-6 | As a motion designer, I place a component. | **Add to comp** under the open card adds one named group (`Name / Variant (vN)`) to the active comp, with the SVG's own hierarchy kept and the new group selected. Clicking a card never places. |
| US-7 | As a motion designer, I get updates after a publish. | Refresh loads the newer manifest; placed layers are untouched. |
| US-8 | As a motion designer, I know when my placed copy is old. | (M4) A read-only badge notes a newer library version exists. No automatic change. |
| US-9 | As anyone, I understand failures. | Missing bridge, missing cache, missing file and missing fonts each show a plain-language message with the fix. |

## 5. Requirements

**Functional:** as stories above. Private components (names starting `_` or `.`) are skipped.

**Non-functional**

| Area | Requirement |
| --- | --- |
| Performance | Panel opens < 2 s at 1,000 components; incremental export < 10 s for 1 change. |
| Fidelity | ≥ 90% of production components visually identical at 100% zoom after placement. |
| Platforms | macOS and Windows; Cavalry 2.x; Figma desktop app; Node 18+. |
| Security | Bridge listens on loopback only, writes only inside the cache, authenticates the plugin. See [SECURITY.md](../SECURITY.md). |
| Privacy | No telemetry. No data leaves the machine. |
| Compatibility | Manifest is versioned (`division-manifest@N`); panel refuses unknown major versions with a clear message. |

## 6. User experience

Panel layout (v1): top row (library name and version, Refresh) → search field → page filter → one column of large cards with full names, grouped by set → status line.

Cards open and close like an accordion, one at a time: an open set shows its variant dropdowns under the card, and **Add to comp** places the chosen variant. The open card has an accent-coloured ring and tint, and a tick beside the list shows where it is in the whole list. Drag-and-drop isn't possible from a Cavalry script panel (spike in M3). Decisions: [ADR-0007](adr/0007-card-list-and-add-to-comp.md), [0008](adr/0008-slash-named-components-share-a-card.md), [0009](adr/0009-mark-the-open-card.md).

## 7. Release plan

See [ROADMAP.md](ROADMAP.md). v1.0 ships after a one-week pilot with a real team.

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| SVG export loses auto layout, approximates effects, and text depends on fonts | Fidelity report (M2); Quiver's techniques; warn on missing fonts |
| Drag-and-drop not possible from a Cavalry panel | Confirmed in the M3 spike; placing is the **Add to comp** button |
| Large variant sets mean many files | Lazy thumbnails; chunked export |
| Dispatch overlaps | Stay focused on library browsing; never chase re-sync |
| Bus factor of 1 | Docs, CI and the AI workflow make the project resumable by anyone |

## 9. Open questions

| # | Question | Owner | Due |
| --- | --- | --- | --- |
| Q1 | ~~Licence: closed internal tool, or open source?~~ **Decided 2026-12-07: open source, MIT** ([ADR-0012](adr/0012-mit-licence.md)) | John | Done |
| Q2 | Should the cache live in a shared network folder for teams (v2)? | John | v1.0 retro |
| Q3 | Distribution: Cavalry script marketplace, GitHub releases, or both? | John | M4 |
| Q4 | Does the brief's "personal access token" sign-in still apply? The plugin approach needs no token for v1. | John | M1.5 |
