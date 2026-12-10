# 0006. division-manifest@2: variables and styles as data (draft)

- **Status:** Accepted
- **Date:** 2026-12-06
- **Deciders:** John (accepted 2026-12-06, when merging #31)

## Context
The roadmap's v1.1 theme is applying Figma variables (colour, number, motion tokens) in Cavalry. To get there we first need the data next to the components, and a real library to look at. The Figma Variables REST API is Enterprise-only, so the Plugin API (`figma.variables`, `getLocal*StylesAsync`) is the only source on every plan.

## Decision
- Add `division-manifest@2`: every `@1` field unchanged, plus two required top-level fields:
  - `variables`: `{ collections: [...], variables: [...] }` with modes, resolved type and raw `valuesByMode` (aliases kept as `{ type: "VARIABLE_ALIAS", id }`, not resolved).
  - `styles`: paint, text, effect and grid styles with their Figma properties.
- Collections and variables hidden from publishing, and styles named `_…`/`.…`, are left out (same rule as private components).
- The exporter writes `@2` **only** when "Include variables and styles (experimental)" is ticked; otherwise it writes `@1` as before. The option is remembered per computer.
- The bridge validates both formats (`schema/division-manifest-2.schema.json`); the panel reads both and ignores the new fields.
- Turning the option on or off, or any change to variables/styles, bumps the library version.
- Nothing is applied in Cavalry yet. Placed layers are untouched ([ADR-0001](0001-sync-stops-at-placement.md)).

## Consequences
- Tooling can start reading real token data without breaking `@1` readers.
- It's a format bump rather than an additive field so readers can tell "no variables" from "exporter didn't collect them".
- Until accepted, `@2` may still change shape without another bump. Once accepted, normal [ADR-0003](0003-manifest-contract.md) rules apply.
- Raw Figma shapes (paints, effects) are stored as Figma gives them; a later version may normalise them for Cavalry.

## Alternatives considered
- **Additive optional fields in `@1`:** allowed by ADR-0003, but readers couldn't tell an old exporter from an empty library, and the roadmap asks for a draft behind a flag.
- **Separate `variables.json` file:** a second contract to version and keep in step with the manifest.
- **Resolve aliases at export:** loses the token structure that motion tokens will need.
