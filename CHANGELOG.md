# Changelog

All notable changes to Division are recorded here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning: [SemVer](https://semver.org) (see [docs/RELEASE.md](docs/RELEASE.md)).

## [Unreleased]

### Added
- MIT licence, copyright neuhue ([ADR-0012](docs/adr/0012-mit-licence.md)).
- A README written for people new to Division: what it does, requirements, install, a two-minute demo without Figma, and how it was built with AI agents.
- A demo library of 15 made-up components (`fixtures/demo-library/`); `npm run demo` loads it through the bridge.
- Release steps for the download zip, the GitHub release and the public repo settings ([RELEASE.md](docs/RELEASE.md)).
- Fidelity report on all 132 Fuyu components ([report](docs/reports/2026-12-m4-fidelity.md)): 39% place with no visible difference today; text weight (#65), inside strokes (#66) and clipped frames (#67) explain every miss. `scripts/fidelity/` re-runs it in a few minutes (#60).
- Performance pass at 1,000 components: the panel shows its first cards in about 30 ms and its first page in about 120 ms ([report](docs/reports/2026-12-m4-performance.md)). `scripts/make-big-library.mjs` makes a big test library. Fixed: the "Show more" button pushed the status line out of view (#59).
- Windows support: `scripts/install-panel.ps1` installs the panel into `%APPDATA%\Cavalry\Scripts`; the panel reads Windows cache paths (backslashes, drive letters, `~\`) and names PowerShell and the `.ps1` installer in its messages on Windows; the bridge's path guard is tested with Windows paths; CI runs the tests and the installer on Windows. Not yet tried in Cavalry on a Windows PC (#58).
- While the panel is open it notices a newer export from Figma within a few seconds and says "Figma exported v8. Click Refresh to load it." The list isn't rebuilt by itself, so an open card keeps its picks. With no library loaded yet, the first export loads straight away (#56).
- A read-only note under the status line when components placed in the open composition have a newer design in Figma, or are no longer in the library: "2 placed components have a newer design in Figma." Its tooltip names them. Placing a component now stores a small note of its source on the placed group ([ADR-0011](docs/adr/0011-placed-copies-carry-a-source-note.md)); Division never changes placed copies (#57).
- Draft `division-manifest@2` ([ADR-0006](docs/adr/0006-manifest-v2-variables-and-styles.md)): with "Include variables and styles (experimental)" ticked, the exporter adds the library's variables and styles as read-only data. Off by default, so exports stay `@1`. The bridge and panel accept both formats; the panel now says so plainly when a manifest's format is unknown (#25).
- Exporter progress bar with counts (checking, thumbnails, sending part N of M), a Cancel button that leaves the library untouched, and a plain-language message when the bridge isn't running or the token is wrong, shown before any export work starts (#24).
- Decision records for the panel redesign: [ADR-0007](docs/adr/0007-card-list-and-add-to-comp.md) (cards that open in place, Add to comp; supersedes ADR-0005 click-to-place), [0008](docs/adr/0008-slash-named-components-share-a-card.md) (icon folders), [0009](docs/adr/0009-mark-the-open-card.md) (ring and tick) and [0010](docs/adr/0010-hash-named-thumbnail-copies.md) (thumbnail copies). Roadmap, PRD, architecture and README brought up to date: M1.5, M2 and M3 done, M4 next (#54).
- Project documentation: roadmap, PRD, architecture, ADRs 0001 to 0006, AI workflow, testing strategy, release process, security policy, contribution guide, GitHub templates.
- `docs/knowledge/cavalry-api.md` with facts verified in the M1 spike.
- Test suite (`npm test`, `node:test`, no dependencies) for the bridge and the panel's helpers (#3).
- Golden fixture `fixtures/library-basic/` and `scripts/load-fixture.mjs` to load it through the bridge without Figma (#4).
- JSON Schema for `division-manifest@1` (`schema/`). The bridge now rejects exports that don't match it, with a readable error (#5).
- CI on every pull request: tests on Node 22 and 24, `scripts/lint.sh` (syntax, no absolute user paths, no committed cache or secrets, shellcheck), and an ajv cross-check of the schema (#7).
- `scripts/install-panel.sh` installs the panel and writes its settings in one command (#2).

### Changed
- A thin strip beside the list shows a tick where the open card sits in the whole list, redrawn when the panel is resized (#53).
- The open card is marked with a ring in Cavalry's accent colour and a faint tint, removed when it closes (#52).
- Cards open and close like an accordion: clicking a card only opens or closes it, and an **Add to comp** button under the open card places the chosen variant (#51).
- Panel redesign (#50): the library name and **Refresh** share the top row and search has its own row. Components are a single column of large cards with full names. Clicking a set's card opens its variant dropdowns right under it (one card open at a time) and the picture follows the chosen variant. The separate picker with Place/Close is gone.
- Fixed: after a re-export, cards could keep showing the old thumbnail until Cavalry restarted (Cavalry remembers pictures by file path, and the path doesn't change). The panel now shows a copy whose name includes the design's hash (#47).
- Components named like `Icon / Camera` now share one card per folder, like a component set: opening the **Icon** card shows an Icon dropdown (Arrow Right, Camera, Upload…). No Figma changes needed; search `icon=camera` works too. Icon pictures keep their square shape (#45).
- The panel remembers your search, page filter and the variant you last chose in each set, and brings them back when you reopen it or Cavalry (stored in Cavalry's preferences) (#37).
- When there is nothing to show, the panel says why and what to do next in plain words, with a button where one helps: not set up, no library yet (the three steps to export one), a library file that couldn't be read or needs a newer Division, an empty library, and no search results (Clear search, Show all pages). Missing thumbnails are counted in the status line (#36).
- Page filter: a dropdown under the search narrows the list to one Figma page. Search now matches every word you type against names, pages and variant properties (`button large`), and `size=small` matches one property. A set found by its variant shows, and opens on, that variant (#35).
- Variants of a component set now share one card, with one dropdown per property (Size, State, …). If a combination doesn't exist, the panel keeps the value you just chose and finds the closest variant (#34; the dropdowns now open under the card, #50).
- The panel shows components as scrolling thumbnail cards (a grid at first, one column since #50). Cards are built a few at a time so the panel never freezes, and the old 60-row cap is gone: "Show more" adds the next 60 (#33).
- The exporter now sends big libraries in parts of about 8 MB, so a 1,000-component export no longer hits the bridge's size limit. Parts wait in a hidden staging folder and only reach the library when the last one arrives (#23).
- When a component is renamed or deleted in Figma, the bridge now removes its old SVG and thumbnail from the cache after the new library is in place. Only files the previous manifest named are ever removed (#22).
- The library version only goes up when something changed (a component looks different, or was added, removed, renamed, moved or resized). Exporting with no changes sends nothing and says the library is up to date (#21).
- **Bridge now needs a token.** It creates one on first run and prints it; paste it into the Division Exporter once. Requests from web pages (any origin but the plugin's `null`) are refused (#6).
- Bridge answers `413` with a clear message when an export is over the size limit, instead of dropping the connection (#6).
- The panel no longer has a hard-coded cache path. It reads `Division_assets/settings.json` next to the script (#1).

### Fixed
- Components whose Figma frame clips its content place as one group again: the clip becomes a Cavalry mask inside the group instead of a stray "Clip" shape at the top of the composition. This also fixes text that came after a clipped frame landing in the wrong place, and multi-line text now keeps Figma's line spacing. On Fuyu, 95% of components now place with no visible difference (#67).
- Borders drawn as inside strokes in Figma are placed at their real width instead of twice as thick. Cavalry ignores the SVG mask Figma uses to cut the stroke, so the panel recreates it as a Cavalry mask on the border. With the text-weight fix, the share of Fuyu components that place with no visible difference rises from 60% to 89% (#66).
- Text set in Medium, Bold or italic in Figma is placed in that style instead of Regular, picked from the styles the font has on this machine. On Fuyu this lifts the share of components that place with no visible difference from 39% to 60% (#65).
- Focus rings and drop shadows now come through when you place a component. Cavalry's SVG import drops Figma's effects, so the panel redraws each one as plain shapes behind the component (with Cavalry's Fast Blur for soft shadows) before importing (#26).
- Text labels now land where they are in Figma when placed (they used to sit at the component's top-left corner). The panel copies each label's position onto the SVG `<text>` before Cavalry imports it (#17).
- Refresh now always says what it did in the status line (loaded, up to date, or updated from vN to vM), instead of looking like nothing happened (#19).
- Panel header no longer cuts off the library name or the Refresh button; Refresh now sits beside the search box (#15).
- Bridge refuses writes that would leave the cache through a symlink, and checks every file path before writing anything (#3).
- Panel search now uses `LineEdit.onValueChanged` (there is no `onTextChanged`).
- Placing a component keeps the SVG's group hierarchy instead of flattening it; the root group is renamed `Name / Variant (vN)`.

## [0.1.0] - 2026-12-06

### Added
- Starter build: Figma exporter plugin, local bridge, cache format `division-manifest@1`, Cavalry panel with search, thumbnails and click-to-place. Not yet tagged in git.
