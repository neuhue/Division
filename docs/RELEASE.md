# Release Process

## Versioning

- Division uses [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH`.
- The **manifest format** (`division-manifest@N`) is versioned separately. A manifest format bump always means at least a MINOR release, and a MAJOR one if old caches stop working.
- Pre-1.0 releases are tagged `v0.x.y`. Milestone ends are good release points (M1.5 → `v0.2.0`, M2 → `v0.3.0`, …).

## Cadence

Release at each milestone end, plus patch releases as needed. No releases between 2026-12-24 and 2027-01-02.

## Checklist

1. All PRs for the release merged; CI green on `main`.
2. Run the [smoke test](TESTING.md#smoke-test--5-minutes-before-every-release-and-on-panelplugin-prs) on macOS (and Windows from M4).
3. Run the fidelity check (from M2) and attach the report.
4. Move *Unreleased* entries in `CHANGELOG.md` under the new version and date.
5. Update the version string in `Division.js` header, `figma-plugin/manifest.json` name or UI, and `bridge/server.mjs` health response.
6. Tag: `git tag -a vX.Y.Z -m "Division vX.Y.Z"` and push the tag.
7. Build the download zip (see [The download zip](#the-download-zip)) and create a GitHub release with notes and the zip attached (see [Publishing a GitHub release](#publishing-a-github-release)).
8. Announce to pilot users with the upgrade steps.

## The download zip

People who don't use git download one zip from the release page. It holds only what's needed to run Division and try the demo:

| In the zip | Why |
| --- | --- |
| `README.md`, `LICENSE`, `CHANGELOG.md`, `package.json` | Instructions, licence, what changed, `npm run demo` |
| `bridge/`, `schema/` | The local bridge and the manifest schema it checks exports against |
| `cavalry-panel/` | The Cavalry panel |
| `figma-plugin/` | The Division Exporter plugin |
| `scripts/install-panel.sh`, `scripts/install-panel.ps1`, `scripts/load-fixture.mjs` | Installers, and the demo loader |
| `fixtures/demo-library/` | The demo library |

Tests, docs, CI and the fidelity tools stay in the repo. Build it from the tag, so the zip matches the tagged code exactly:

```bash
V=v1.0.0
git archive --format=zip --prefix="Division-$V/" -o "Division-$V.zip" "$V" \
  README.md LICENSE CHANGELOG.md package.json bridge schema cavalry-panel figma-plugin \
  scripts/install-panel.sh scripts/install-panel.ps1 scripts/load-fixture.mjs fixtures/demo-library
```

Before publishing, unzip it in a new folder and follow the README from step 1 (install, start the bridge, `npm run demo`).

## Publishing a GitHub release

On github.com, in the repo:

1. Click **Releases** (right-hand column), then **Draft a new release**.
2. **Choose a tag:** pick the tag you pushed (for example `v1.0.0`).
3. **Release title:** `Division v1.0.0`.
4. **Description:** paste that version's section from `CHANGELOG.md`, with a short "Install" line pointing to the README.
5. Drag `Division-v1.0.0.zip` into the **Attach binaries** box.
6. Click **Publish release**. GitHub also adds its own "Source code" zips; ours is the one to point people to.

## Public repo settings

Set once when the repo goes public (repo page, gear icon next to **About**, and **Settings > General** for the preview image):

- **Description:** `Browse and place your Figma component library inside Cavalry, as editable layers. Built with AI agents.`
- **Topics:** `cavalry`, `figma`, `figma-plugin`, `design-systems`, `motion-design`, `design-tools`, `ai-assisted-development`
- **Social preview:** an image 1280 × 640 px (Settings > General > Social preview). Until there's a better one, `docs/media/demo-library.png` placed on a 1280 × 640 canvas works.
- Untick **Packages** and **Deployments** under About, since there are none.
- **Pin it** on the profile: on github.com/neuhue, click **Customize your pins** and tick Division.

## Hotfixes

Branch `fix/<issue>` from the release tag, fix, release `vX.Y.(Z+1)`, merge back to `main`.

## Rollback

Users reinstall the previous release's files. The cache is forward-compatible within a manifest major version; `history/` keeps previous manifests.
