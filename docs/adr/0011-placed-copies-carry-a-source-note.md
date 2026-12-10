# 0011. Placed copies carry a note of their source, read only to say "newer in Figma"

- **Status:** Accepted (John, 2026-12-07)
- **Date:** 2026-12-07
- **Deciders:** John

## Context
PRD US-8 asks for a read-only note when a placed copy is older than the library. ADR-0001 says Division never changes a placed copy, and that a read-only "newer version available" note is the furthest it may go.

Until now a placed group only carried the library version in its name (`Button / Large  (v7)`). A version number alone can't tell whether *that* component changed: the library version goes up when any component changes. Names can also be edited by the designer.

Cavalry lets a script store data on a layer (`api.setUserData`), which survives duplicating the layer (checked 2026-12-07).

## Decision
When Division places a component, it stores a small note on the placed group, under the key `division`, as part of placing it:
`{ library, version, id, key, hash, label }`.

After that Division only **reads** it. On panel open, Refresh and after each placement, the panel walks the open composition (read only), finds groups with the note, and compares each `hash` with the library's. It shows one line under the status line, such as "2 placed components have a newer design in Figma.", with a tooltip naming them and saying the copies are unchanged. Groups placed before this change are matched by their name and the component's `changedInVersion`.

## Consequences
- The note is exact per component, not per library version.
- Nothing in the comp is ever changed, selected or renamed after placement. Tests check that.
- The panel walks the comp's layer tree (up to 20,000 layers, not inside placed groups). Very large scenes could make Refresh slower; the M4 performance pass should time it.
- The note travels with copies a designer duplicates, which is right: a duplicate is the same design.
- Still to check: that the note survives saving and reopening a scene (the docs say it is saved on the layer; not yet tried).

## Alternatives considered
- **Version in the name only.** No change needed, but it says "older library" even when this component didn't change, which would cry wolf.
- **A list of placements kept by the panel (in preferences or a file).** Breaks when scenes are copied between machines, and can't follow layers the designer moves or renames.
- **Offering to update the copy.** Out of scope by ADR-0001.
