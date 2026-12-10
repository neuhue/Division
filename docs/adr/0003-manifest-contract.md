# 0003. The versioned manifest is the only contract

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** John

## Context
The exporter, bridge and panel run in three different runtimes and will be worked on by different people and agents in parallel. A future After Effects adapter should reuse the exporter untouched.

## Decision
`manifest.json` with `format: "division-manifest@N"` is the only interface between producer and consumers.
- Breaking changes bump `N`; consumers support `N` and `N-1` for one release.
- Additive optional fields need no bump.
- A JSON Schema per major version is the formal definition and is validated in CI.

## Consequences
- Exporter and panel can be developed and tested independently against fixtures.
- New hosts only need a manifest reader.
- Every contract change needs a schema change, a fixture update and a changelog entry in the same PR.

## Alternatives considered
- **Direct plugin-to-panel messaging:** impossible without Cavalry networking; couples runtimes.
- **Unversioned JSON:** cheap now, painful the first time a field changes.
