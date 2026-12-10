# 0004. Panel is a single plain-JS file with no build step

- **Status:** Accepted
- **Date:** 2026-12-06
- **Deciders:** John

## Context
Cavalry runs UI scripts as plain JavaScript from its Scripts folder. There is no module loader. Installing must be a file copy.

## Decision
`cavalry-panel/Division.js` stays one self-contained file with no imports, no transpilation and no bundler. Pure logic (search matching, labels, manifest parsing) is written so it can also be loaded by Node tests via a small test harness that stubs `api` and `ui`.

## Consequences
- Install is one copy; debugging is reading the file.
- The file will grow. Keep sections clearly marked; revisit a concatenation build if it passes ~1,000 lines.
- Only ES features Cavalry's engine supports may be used. When unsure, check with the Cavalry MCP `preflight_script`.

## Alternatives considered
- **Bundler (esbuild) to one file:** adds a toolchain for little gain at current size.
