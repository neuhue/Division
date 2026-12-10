# Division Roadmap

| | |
| --- | --- |
| **Owner** | John (product + engineering lead) |
| **Status** | Living document. Reviewed at the end of every milestone. |
| **Last updated** | 2026-12-07 |
| **Related** | [PRD](PRD.md) · [Architecture](ARCHITECTURE.md) · [ADRs](adr/) · [Changelog](../CHANGELOG.md) |

This roadmap says **what** we are building, **in what order**, and **how we know each step is done**.
It is not a promise of dates. Dates are targets; exit criteria are the commitment.

---

## 1. Where we are

| Milestone | State | Notes |
| --- | --- | --- |
| M1. Spike | ✅ **Done** (2026-12-06) | Panel installed and tested live in Cavalry. All `VERIFY` calls confirmed. See [Cavalry API knowledge](knowledge/cavalry-api.md). |
| M1.5. Foundations | ✅ **Done** (2026-12-06) | Items 1 to 9 merged (#8 to #14). Settings file, token-protected bridge, schema, fixtures, tests and CI. |
| M2. Exporter polish | ✅ **Done** (2026-12-06) | Items 1 to 5 merged (#27 to #31) plus the effects fix (#32). Fidelity so far covers effects only ([report](reports/2026-12-m2-fidelity-effects.md)). |
| M3. Panel UX | ✅ **Done** (2026-12-07) | Items 1 to 6 merged (#39 to #44), then John's redesign: one column of cards that open in place with **Add to comp** (#50, #51), a ring and a tick marking the open card (#52, #53), icon folders as one card (#46) and fresh thumbnails after a re-export (#49). See ADRs [0007](adr/0007-card-list-and-add-to-comp.md) to [0010](adr/0010-hash-named-thumbnail-copies.md). |
| M4. Hardening + real-library pilot | 🚧 **In progress** | Merged: note when Figma exports something newer (#61), read-only note on placed copies with a newer design (#62, [ADR-0011](adr/0011-placed-copies-carry-a-source-note.md)), Windows support (#63), performance pass (#64), fidelity report ([report](reports/2026-12-m4-fidelity.md), #68) and fixes: text weight (#69), inside strokes (#70), clipped frames and line spacing (#72): 95% of Fuyu components now place with no visible difference, up from 39%. Left: a one-week light pilot (item 6, issue 73). |
| v1.0 release | Planned | Target: mid January 2027 (holidays included). |
| Public launch | 🚧 **In progress** | Getting the repo ready for the public (see [Launch readiness](#launch-readiness)). |

**Still open from earlier milestones** (carried into M4; each is a check, not new code):

- [ ] M1.5 exit: a fresh clone on a second Mac passes the [smoke test](TESTING.md) with no edits (owner: John).
- [ ] M1.5: the plugin's bridge token field and the `Origin: null` check, tried in the real Figma desktop app.
- [ ] M1.5: protect `main`. The private repo is on GitHub's free plan, which has no branch protection; CODEOWNERS is in place.
- [ ] M2 exit: time a full production export (target < 2 min) and a one-component export (target < 10 s).
- [ ] M2 item 6: extend the fidelity report beyond effects (gradients, text, masks, images) on the production library.
- [ ] M3 exit: usability check with 2 or more motion designers (find and place 5 named components in under 60 s total).
- [ ] Panel checks not yet done live: a new thumbnail showing straight after a re-export (#49); the tick strip after making the panel taller (#53).
- [ ] Delete the old `test-` files from your local `cache/assets/components/` (owner: John; `cache/` is not in git).
- [ ] No release has been tagged yet. Tag `v0.2.0` or later per [RELEASE.md](RELEASE.md) when John chooses.

### Launch readiness

Started 2026-12-07. Division goes public as a portfolio piece. What makes it easy for strangers to try:

- [x] MIT licence, copyright neuhue ([ADR-0012](adr/0012-mit-licence.md))
- [x] README for strangers: pitch, requirements, install, two-minute demo, "Built with AI" section
- [x] Demo library (`fixtures/demo-library/`, `npm run demo`), so anyone can try it without a Figma file
- [x] Download zip and GitHub release steps written down ([RELEASE.md](RELEASE.md#the-download-zip))
- [ ] Record a short Figma-to-Cavalry GIF for the README (owner: John)
- [ ] Repo description, topics, social preview and profile pin ([RELEASE.md](RELEASE.md#public-repo-settings); owner: John, after the move to the public account)
- [ ] Fresh install from the README alone on another Mac or the Windows PC (also a [v1.0 criterion](#5-v10-release-criteria))
- [ ] Tag the first release and publish it with the download zip

---

## 2. Guiding principles

1. **Sync stops at placement.** The panel stays current; placed layers never change. ([ADR-0001](adr/0001-sync-stops-at-placement.md))
2. **Local first.** No hosted service in v1. Works offline and on every Figma plan. ([ADR-0002](adr/0002-plugin-and-local-bridge.md))
3. **The manifest is the contract.** The exporter and panel only meet at `division-manifest@N`. Either side can be rewritten freely as long as the contract holds. ([ADR-0003](adr/0003-manifest-contract.md))
4. **Gate on evidence.** Each milestone ends with a demo and a written result, not just merged code.
5. **AI-native, human-accountable.** Agents do a large share of the work; a named human owns every merge. ([AI workflow](AI_WORKFLOW.md))

---

## 3. Milestones

Each milestone lists its goal, scope, exit criteria and the risks it retires. Work items become GitHub issues labelled with the milestone (`m1.5`, `m2`, …). Sizes: **S** < ½ day, **M** ≈ 1 day, **L** 2 to 3 days.

### M1.5. Foundations ✅ Done 2026-12-06

**Goal:** a second engineer, or an AI agent with no prior context, can clone the repo, run everything, and ship a reviewed change in under an hour.

| # | Item | Size | Area |
| --- | --- | --- | --- |
| 1 | Host the repo (private GitHub), protect `main`, add CODEOWNERS | S | infra |
| 2 | Remove the hard-coded cache path from `Division.js` (read from a settings file or the script's own folder) | M | panel |
| 3 | Bridge: reject requests without a per-install token, or from any origin other than the Figma plugin's `null` origin ([SECURITY](../SECURITY.md)) | M | bridge |
| 4 | Bridge: answer `413` when the body is over the limit instead of dropping the connection | S | bridge |
| 5 | `node --test` suite for the bridge (path guard, atomic writes, format check) | M | bridge |
| 6 | JSON Schema for `division-manifest@1`; validate in bridge and in tests | M | contract |
| 7 | Golden fixture library in `fixtures/` (replaces the `test-` files in `cache/`) | S | test |
| 8 | CI on every PR: `node --check`, bridge tests, schema validation, lint | M | infra |
| 9 | `scripts/install-panel.sh` so nobody copies files by hand | S | dx |

**Exit criteria:** CI green on `main`; a fresh clone on a second Mac passes the [Testing](TESTING.md) smoke test with no edits to source; no absolute user paths in the repo.

**Retires:** "only works on John's machine"; untested bridge; local-network write exposure.

### M2. Exporter polish ✅ Done 2026-12-06

**Goal:** the Figma plugin handles a real production library quickly and tells the user what happened.

| # | Item | Size |
| --- | --- | --- |
| 1 | Progress UI with counts, cancel, and a clear error when the bridge is not running | M |
| 2 | Batch large libraries (chunked POSTs) so a 1,000-component export stays under the body limit | L |
| 3 | Version only bumps when something changed (today every run bumps it) | S |
| 4 | Clean up orphaned assets when a component is renamed or deleted | M |
| 5 | Export variables and styles as data in the manifest (read-only, not applied) as `division-manifest@2` draft, behind a flag | L |
| 6 | Real-library fidelity report: gradients, text, masks, effects, images. Fixes filed as issues | M |

**Exit criteria:** full export of the production library in under 2 minutes; incremental export of one changed component in under 10 seconds; fidelity report published in `docs/reports/`.

**Retires:** large-library scale; unknown SVG fidelity.

### M3. Panel UX ✅ Done 2026-12-07

**Goal:** the panel feels like Figma's Assets panel.

| # | Item | Size |
| --- | --- | --- |
| 1 | Thumbnail grid layout with lazy loading (replaces the 60-row list cap). Later replaced by one column of large cards ([ADR-0007](adr/0007-card-list-and-add-to-comp.md)); lazy loading and "Show more" kept | L |
| 2 | Group by component set; variant picker on each set. The picker now opens in place under the card, with **Add to comp** ([ADR-0007](adr/0007-card-list-and-add-to-comp.md)) | L |
| 3 | Page filter and search by variant property | M |
| 4 | Empty, loading and error states with plain-language next steps | S |
| 5 | Remember panel settings between sessions | S |
| 6 | Investigate drag-and-drop into the viewport (spike, time-boxed to ½ day; click-to-place stays the fallback). **Done: not possible with today's Script UI API; placing stays a click (now the Add to comp button)** ([report](reports/2026-12-m3-drag-and-drop-spike.md)) | S |

**Exit criteria:** usability check with 2 or more motion designers, each finding and placing 5 named components in under 60 seconds total, without help.

### M4. Hardening and real-library pilot (target: weeks of 2027-01-04 and 2027-01-11)

**Goal:** a team uses Division on real work for one week.

| # | Item | Size |
| --- | --- | --- |
| 1 | Fidelity fixes from the M2 report (reference: Quiver's importer). ✅ Done in #68 to #72: 95% of Fuyu components place with no visible difference (was 39%); the rest is #71 | L |
| 2 | "Newer version available" badge (read-only, per [ADR-0001](adr/0001-sync-stops-at-placement.md)). ✅ Done in #62 ([ADR-0011](adr/0011-placed-copies-carry-a-source-note.md)) | M |
| 3 | Refresh detection on panel open. ✅ Done in #61: while open, the panel notices a newer export within seconds | S |
| 4 | Windows paths and install script (Cavalry runs on Windows). ✅ Done in #63 (CI on Windows; not yet tried on a real Windows PC) | M |
| 5 | Performance pass: 1,000-component library opens in under 2 seconds. ✅ Done in #64 (first cards in about 30 ms; [report](reports/2026-12-m4-performance.md)) | M |
| 6 | Pilot with one team; collect feedback in a tracked issue. 🚧 Light version agreed with John on 2026-12-07 (issue 73): John, plus one teammate if easy, uses Division on one real project for a week; problems are logged in #73; then fixes, tag v0.1 and close M4 | M |

**Waived for M4 (John, 2026-12-07), to keep it light:** a second-Mac clean install, a Windows PC test and a formal usability session with 2+ designers. They are not dropped: the v1.0 release criteria in [§5](#5-v10-release-criteria) still require clean Mac and Windows installs, and the usability metric in §6 still applies.

**Exit criteria (v1.0 release gate):** see [§5](#5-v10-release-criteria).

---

## 4. After v1.0 (Now / Next / Later)

Not committed. Ordered by current belief about value; revisited at the v1.0 retro.

| Horizon | Theme | Ideas |
| --- | --- | --- |
| **Next** (v1.1 to v1.3) | Depth | Apply Figma variables as Cavalry attributes, including motion tokens; favourites and recents; multiple libraries; library publish detection via Figma REST (personal access token, opt-in). |
| **Later** (v2) | Reach | Shared team cache on a network drive; signed releases; Figma `LIBRARY_PUBLISH` webhook via an optional hosted relay. |
| **Exploring** | New hosts | After Effects adapter on the same manifest once After Effects UXP support leaves beta ([ADR-0003](adr/0003-manifest-contract.md) keeps this cheap). |
| **Won't do** | Scope guard | Updating or re-syncing placed layers ([ADR-0001](adr/0001-sync-stops-at-placement.md)). |

---

## 5. v1.0 release criteria

All must be true:

- [ ] Every M1.5 to M4 exit criterion met, or explicitly waived in writing in the release issue.
- [ ] Zero open `severity:high` bugs.
- [ ] Fidelity: ≥ 90% of production components place with no visible difference at 100% zoom (measured by the fidelity report).
- [ ] Install from scratch on a clean Mac and a clean Windows machine in under 10 minutes using only the README.
- [ ] [Security](../SECURITY.md) checklist complete.
- [ ] Release notes and [Changelog](../CHANGELOG.md) updated; version tagged per [Release process](RELEASE.md).

---

## 6. Success metrics

| Metric | Target at v1.0 | How measured |
| --- | --- | --- |
| Time to find and place a component | < 15 s median | Usability sessions (M3, M4) |
| Library freshness | Panel reflects a publish within 1 Refresh | Manual check in pilot |
| Placement fidelity | ≥ 90% pixel-match | Fidelity report |
| Pilot adoption | ≥ 3 designers use it on ≥ 3 days | Pilot feedback issue |
| Contributor onboarding | First PR in < 1 hour | Timed with the next new contributor |

---

## 7. Top risks

Full list and mitigations: [PRD §8](PRD.md#8-risks). The ones that can move dates:

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| SVG fidelity worse than expected on real components (masks, effects, text) | Medium | High | M2 fidelity report early; borrow Quiver's fixes; fall back to PNG for unsupported effects with a visible warning |
| Large libraries exceed the bridge body limit or slow the panel | Medium | Medium | Chunked export (M2, done), cards built a few at a time (M3, done); M4 performance pass |
| Fonts missing on a designer's machine | High | Medium | Detect and warn on placement; document in README |
| Dispatch ships a browse feature | Low | Medium | Keep the differentiator: always-current library browsing |
| Single maintainer (bus factor 1) | High | High | M1.5 foundations, docs, AI workflow so others can pick up work |

---

## 8. How this roadmap changes

- Anyone may propose a change by opening a PR against this file. Changes to scope or principles need an [RFC](rfcs/0000-template.md) or [ADR](adr/).
- At each milestone end the owner updates §1, moves finished items to the [Changelog](../CHANGELOG.md), and writes a 5-line retro in the milestone's GitHub issue.
