# Testing Strategy

| | |
| --- | --- |
| **Owner** | John |
| **Last updated** | 2026-12-07 |

## Test pyramid

| Layer | What | Where | Runs |
| --- | --- | --- | --- |
| **Unit** | Pure functions: hash, slug, variant parsing, search matching, labels, `safeJoin` | `test/unit/` (`node --test`) | CI, every PR |
| **Contract** | Every fixture manifest validates against the JSON Schema; exporter output validates too | `test/contract/` | CI, every PR |
| **Integration** | Bridge end to end: POST a fixture export to a temp cache, check files, history and atomic ordering | `test/integration/` | CI, every PR |
| **Host (manual or agent-driven)** | Panel in Cavalry; exporter in Figma desktop | Checklist below | Before merge on panel/plugin PRs; every release |
| **Fidelity** | Place every component of the production library; compare against Figma PNGs | Not automated yet: done by hand for effects in [the M2 report](reports/2026-12-m2-fidelity-effects.md); a script is planned with the M4 fidelity fixes | Each milestone, every release |

Run everything with `npm test` (no install step: the tests use only Node's built-in `node:test`).

| Folder | Contents |
| --- | --- |
| `test/contract/` | Every fixture looks exactly like exporter output; fixtures, the README example and the exporter's real output all pass the manifest schema; known-bad manifests fail |
| `test/unit/` | `safeJoin`; exporter helpers (`slug`, `hash`, `variantProps`); panel helpers loaded in Node with stubbed `api`/`ui` ([ADR-0004](adr/0004-panel-plain-js-no-build.md)) |
| `test/integration/` | Real bridge on a random port with a temp cache: writes, history, ordering, rejections, symlink escape |
| `test/support/` | Helpers: `startBridge()`, `loadPanel()` |

CI ([.github/workflows/ci.yml](../.github/workflows/ci.yml)) runs on every pull request and every push to `main`:

| Job | What |
| --- | --- |
| Tests | `npm test` on Node 22 and 24 |
| Lint | `scripts/lint.sh`: `node --check` on all JS (and the plugin UI's script), JSON parses, no absolute user paths, nothing from `cache/` or secrets committed, `shellcheck` |
| Schema cross-check | A full JSON Schema validator (ajv) checks the fixtures against the schema too, so the bridge's small validator can't quietly disagree |

`bridge/server.mjs` exports `createBridge({ cache, maxBytes })` so tests can start it without a fixed port.

## Fixtures

- `fixtures/library-basic/`: 3 components, one set with 2 variants, laid out like a real export (made from the M1 `test-` files; see [fixtures/README.md](../fixtures/README.md)).
- `node scripts/load-fixture.mjs` sends a fixture through a running bridge, so the panel can be tried without Figma.
- `test/contract/fixtures.test.mjs` checks every fixture against the exporter's own `slug` and `hash`.
- `fixtures/library-basic-v2/`: the same components as a `division-manifest@2` draft, with variables and styles.
- Planned, not built yet: `fixtures/library-hard/` (gradients, masks, live text, effects, images, nested instances, 200+ variants), with the M4 fidelity fixes.
- Fixtures contain no proprietary designs.

## Smoke test (≈ 5 minutes, before every release and on panel/plugin PRs)

1. `node bridge/server.mjs` prints a token; `curl http://127.0.0.1:7777/health` returns `ok: true`. Paste the token into the plugin.
2. Run *Division Exporter* on the fixture library (or `node scripts/load-fixture.mjs` without Figma); bridge logs `v<N>: wrote <M> files`.
3. Open the Division panel in Cavalry; header shows library name and version.
3a. The top row shows the library name and version on the left and **Refresh** on the right; the search box is below it. Cards are one column; long names such as "Segmented Control" show in full. Click Button: its dropdowns open under it, with an accent-coloured ring and tint around the card, and the picture changes as you pick. Click Icon Button: Button closes. Click Icon Button again: it closes. **Add to comp** places the chosen variant.
4. Search `button`; only button cards remain. Search `size=small`; only sets with a Small variant remain. Pick a page in the page menu; only that page's cards remain. Search `zzz`; the "Nothing matches" message and **Clear search** appear.
5. Click a set's card; its dropdowns open under it. Change a dropdown, click **Add to comp**; one group `Button / Large, Default (vN)` appears, selected, hierarchy intact. Click a standalone card; it opens to just **Add to comp**, which places it.
5a. Close and reopen the panel; the search, page and last-chosen variant come back.
6. Change a component in Figma, re-export, click Refresh; version increments; the earlier placed group is **unchanged**.

## Using the Cavalry MCP for host tests

- `preflight_script` before running any script.
- Run placement via `execute_script`, then inspect the layer tree.
- Use composition-mode snapshots for visual checks; layer snapshots of SVG groups render incorrectly.
- Clean up with `cleanup_workspace` afterwards.

## Bugs found in testing

File with the bug template, add `severity:high|medium|low`, link the test that would have caught it, and add that test in the fix PR.
