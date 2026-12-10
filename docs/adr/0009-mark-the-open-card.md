# 0009. Mark the open card with a ring, a tint and a tick beside the list

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** John (asked for and chose these in #52 and #53; accepted 2026-12-07, when merging #55)

## Context
With one card open at a time ([ADR-0007](0007-card-list-and-add-to-comp.md)), designers need to see at a glance which card the dropdowns and Add to comp belong to, and where that card is after scrolling away. John asked for a mark on the scroll bar. Cavalry script UIs can't read or set a ScrollView's scroll position and can't draw on its bar (see [knowledge](../knowledge/cavalry-api.md)).

## Decision
- The open card gets a **2px rounded ring in Cavalry's accent colour** (`ui.getThemeColor("Accent1")`) and a **faint background tint**. Both are removed when it closes.
- A thin **tick strip** (6px, a `ui.Draw` widget) sits beside the list's scroll bar. It shows a tick, in the same accent colour, at the open card's place in the whole list, like the marks in a code editor's scroll bar. It is redrawn when a card opens or closes, as cards load, and when the panel is resized.
- The tick's position is worked out from measured card heights, because the real scroll position can't be read.

## Consequences
- The open card stands out in any Cavalry theme that defines an accent colour.
- The tick is an estimate. If Cavalry changes its widget padding it could drift by a few pixels.
- The tick is only a marker: clicking it can't scroll to the card, because the scroll position can't be set.
- Making the panel taller after it has opened was never tested live, nor were other themes, Windows, or lists longer than one "Show more" page.

## Alternatives considered
- **Draw on the real scroll bar or scroll to the card:** not possible with today's script UI API.
- **Ring only, no tick:** doesn't help once the open card is scrolled out of view.
- **Pin the open card at the top:** moves cards around under the user's cursor.
