# 0001. Sync stops at placement

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** John

## Context
Motion designers heavily modify components after placing them: they split groups, add keyframes, rename layers and add effects. Any automatic update to a placed copy risks destroying animation work. Competing tools (Dispatch) invest heavily in re-sync by stable IDs, and it is the hardest, most fragile part of their product.

## Decision
Division keeps the **library** current. Once a component is placed in a composition, it is a plain editable copy. Division never modifies, relinks or re-syncs placed layers.

The furthest Division may go is a **read-only** note that a newer library version exists (the placed group's name already carries `(vN)`).

## Consequences
- The panel never needs to track placed layers, which keeps it simple and safe.
- Designers who want a newer version place it again and copy animation across by hand.
- Any PR that changes layers other than those created in the current `place()` call is out of scope and should be rejected. This rule is repeated in `CLAUDE.md` so agents see it.

## Alternatives considered
- **Full re-sync by ID** (Dispatch's approach): high value for static layouts, high risk for animated work, large effort.
- **Opt-in "replace with latest"** button: reconsider after v1 with pilot evidence, via a new ADR.
