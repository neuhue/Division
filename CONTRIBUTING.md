# Contributing to Division

Thanks for helping. This guide gets you from clone to merged PR. If you are an AI agent, also read [`CLAUDE.md`](CLAUDE.md) and [`docs/AI_WORKFLOW.md`](docs/AI_WORKFLOW.md).

## Before you start

- Read the one scope rule: **sync stops at placement** ([ADR-0001](docs/adr/0001-sync-stops-at-placement.md)).
- Check the [Roadmap](docs/ROADMAP.md) and open issues. Work that isn't on the roadmap starts as an issue or an [RFC](docs/rfcs/0000-template.md), not a PR.
- Comment on the issue you're taking so nobody duplicates it.

## Setup

| Need | Version |
| --- | --- |
| macOS (Windows from M4) | |
| Node.js | 18 or newer |
| Figma desktop app | current |
| Cavalry | 2.x, with the MCP server enabled in Preferences if you use AI tools |

```bash
git clone <repo-url> division && cd division
node bridge/server.mjs                 # leave running
# Figma: Plugins › Development › Import plugin from manifest… › figma-plugin/manifest.json
scripts/install-panel.sh               # installs the panel into Cavalry
```

Run the tests with `npm test` and the repo checks with `scripts/lint.sh` (Node 22+ for the tests; nothing to install).
CI runs both on every pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

Full run instructions: [README](README.md#run-it-v0). Testing: [docs/TESTING.md](docs/TESTING.md).

## Branches and commits

- `main` is always releasable and protected. No direct pushes.
- Branch names: `<type>/<issue#>-<slug>`, for example `feat/42-variant-picker`, `fix/57-bridge-413`.
- Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `spike`.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org): `feat(panel): add variant picker`. Scopes: `plugin`, `bridge`, `panel`, `manifest`, `docs`, `ci`.
- Work done with an AI agent adds a `Co-Authored-By:` trailer naming the model.

## Pull requests

1. Open a **draft** PR early. Fill in the [template](.github/PULL_REQUEST_TEMPLATE.md).
2. Keep it small: one concern, ideally under 400 changed lines.
3. Include **evidence** of testing: commands and output, screenshots, or a GIF of the panel.
4. CI must be green. Don't skip or weaken tests.
5. One approving review from a code owner ([CODEOWNERS](.github/CODEOWNERS)). Squash-merge.
6. Update `CHANGELOG.md` under *Unreleased* for any user-visible change.

## Code style

| Area | Rules |
| --- | --- |
| Panel (`cavalry-panel/`) | Plain JS, no modules, no build ([ADR-0004](docs/adr/0004-panel-plain-js-no-build.md)). `var`/`function` style matching the file. Confirm every new Cavalry call ([knowledge base](docs/knowledge/cavalry-api.md)) or mark it `// VERIFY:`. |
| Bridge (`bridge/`) | ES modules, Node built-ins only, no dependencies. |
| Plugin (`figma-plugin/`) | Plain JS. No network calls except to the bridge. |
| All | 2-space indent, double quotes, semicolons. Comments explain *why*. |

## Changing the manifest

The manifest is the contract between all parts ([ADR-0003](docs/adr/0003-manifest-contract.md)). A PR that changes it must update the schema, the fixtures, the README example and the changelog together, and bump the format version if it's breaking.

## Decisions

- Small decisions: in the PR description.
- Hard-to-reverse or cross-component decisions: an [ADR](docs/adr/README.md).
- New features or scope changes: an [RFC](docs/rfcs/0000-template.md) first.

## Reporting bugs and security issues

Bugs: use the bug report issue template. Security: see [SECURITY.md](SECURITY.md); don't open a public issue.

## Code of conduct

Be kind, assume good intent, critique the work and not the person. The maintainer may remove content or contributors that don't meet this.
