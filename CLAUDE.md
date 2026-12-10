# Division

A component library panel inside **Cavalry** that stays in sync with a **published Figma library**.
Motion designers browse, search and place components into a composition, like Figma's Assets panel.

Project brief (scope, architecture, plan): https://claude.ai/artifact/5LeZ3Cv7GJCJkPAQGK1K4e

## The one scope rule

**Sync stops at placement.** The library in the panel updates when Figma publishes.
Once a component is placed in a composition it is a plain editable copy, and Division never changes it again.
Do not add features that modify placed layers (re-sync, relinking, auto-updates). A read-only
"newer version available" note is the furthest v2 may go.

## Architecture

```
Figma library file
  └─ figma-plugin/            Division Exporter: exports changed components (SVG + PNG + manifest)
        │  POST http://localhost:7777/export
        ▼
bridge/server.mjs             Node 18+, no dependencies; writes into cache/
        ▼
cache/                        manifest.json, assets/, history/  (generated, not committed)
        ▼  read by
cavalry-panel/Division.js     Cavalry UI script (the panel)
```

- Figma plugins can't write to disk, which is why the bridge exists.
- The Variables REST API is Enterprise-only, so all Figma reading goes through the plugin (Plugin API works on every plan).
- Manifest format is `division-manifest@1` (plus a draft `@2` with variables/styles behind an exporter flag, ADR-0006); formal definition `schema/division-manifest-1.schema.json` (checked by
  `bridge/validate.mjs`, a dependency-free subset validator). Change it only with a version bump.
- The bridge must only write inside the cache folder (`safeJoin`). Keep that guard, and the token + origin check on `/export`.

## Current milestone: 4. Hardening and real-library pilot

M1 (spike), M1.5 (foundations), M2 (exporter polish) and M3 (panel UX) are done. M4 goal: a team uses Division
on real work for one week. Items, exit criteria and the checks still open from earlier milestones: `docs/ROADMAP.md`.

Panel design (ADRs 0007 to 0010): one column of large cards; clicking a card only opens or closes it (one open at a
time, ring + tick mark it); **Add to comp** under the open card places. `Folder / Name` components share a card.
Thumbnails show from hash-named copies. Script panels get no key events (no Escape) and can't read the scroll position.
Verified Cavalry facts are in `docs/knowledge/cavalry-api.md`: read it before panel work and add to it when you confirm something new.

Use the **Cavalry MCP server** (Cavalry open, MCP enabled in Preferences) to check APIs and run tests:
search the API and docs before guessing a call, and preflight scripts before running them.
Snapshot in composition mode; layer snapshots of SVG groups render incorrectly.

## Working conventions

- The Cavalry panel is plain JavaScript run by Cavalry's script engine: no modules, no build step.
- Run `npm test` (node:test, no dependencies). Also test bridge changes with `node --check` and a curl POST to `/export` against a temp cache (`DIVISION_CACHE=/tmp/x`).
- Install the panel with `scripts/install-panel.sh` (copies `Division.js` and writes `Division_assets/settings.json`).
- SVG import fidelity reference: Quiver (open source Figma-to-Cavalry importer).
- Closest existing tool to compare against: Dispatch (Figma-to-Cavalry with re-sync).

## How to work here (agents)

Full process: `docs/AI_WORKFLOW.md`. In short:
- Work from a GitHub issue with acceptance criteria; one issue, one branch (`<type>/<issue#>-<slug>`), one PR.
- Verify per area (AI_WORKFLOW.md §5) and paste real evidence in the PR. List anything you could not verify.
- Never: modify placed layers; change the manifest without format bump + schema + fixtures; weaken `safeJoin`
  or bind the bridge beyond 127.0.0.1; commit `cache/`, tokens or absolute user paths; skip tests; merge.
- New Cavalry API call you can't confirm: mark the line `// VERIFY:` and say so in the PR.
- Hard-to-reverse decisions: draft an ADR in `docs/adr/` (a human accepts it).
- Learned something the next agent needs? Put it in the repo (docs, knowledge/, ADR), not just in chat.
- Commits: Conventional Commits (`feat(panel): …`) with a `Co-Authored-By:` trailer naming the model.

## Key docs

`docs/ROADMAP.md` · `docs/PRD.md` · `docs/ARCHITECTURE.md` · `docs/adr/` · `docs/TESTING.md` · `CONTRIBUTING.md` · `SECURITY.md`

## References

- Cavalry scripting API: https://cavalry.studio/docs/tech-info/scripting/api-module/
- Cavalry script UIs: https://cavalry.studio/docs/tech-info/scripting/script-uis/
- Figma Plugin API: https://developers.figma.com/docs/plugins/
