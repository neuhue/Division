# 0005. Click-to-place is the v1 placement interaction

- **Status:** Superseded by [0007](0007-card-list-and-add-to-comp.md) (2026-12-07)
- **Date:** 2026-12-06
- **Deciders:** John

## Context
The brief wanted drag-and-drop from the panel into the viewport. Cavalry's script UI documents `ImageButton.onClick` but no drag source into the viewport. The M1 spike confirmed click-to-place works end to end.

## Decision
v1 places a component into the active composition on click, as a single named group at comp centre, selected. Drag-and-drop gets a half-day spike in M3; if it is not supported it is dropped from v1 without further work.

## Consequences
- Reliable, already-tested path for v1.
- Designers move the placed group themselves.

## Alternatives considered
- **Block v1 on drag-and-drop:** unknown feasibility; would put the release at risk.
