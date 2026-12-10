# 0007. One column of cards that open in place; "Add to comp" places

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** John (chose the design in #50 and #51; accepted 2026-12-07, when merging #55)
- **Supersedes:** [0005](0005-click-to-place.md)

## Context
M3 shipped a thumbnail grid (#39) and a separate variant picker with its own Place and Close buttons (#40). Used on the real Fuyu library, two things went wrong:

- In a narrow Cavalry panel the grid's small cards cut long names short ("Segmented Co…"), so designers couldn't tell components apart.
- The separate picker took the user away from the list, and clicking a card to place it made it too easy to drop a component into the comp by accident while browsing.

ADR-0005 had made "click places" the v1 interaction. The drag-and-drop spike (#44) confirmed that a script panel can't start a drag, so a button or a click remains the only way to place.

## Decision
- The panel shows components as **one column of large cards** with their **full names**.
- Cards behave like an **accordion**: clicking a card opens it, and only **one card is open at a time** (opening another closes the first). Clicking the open card closes it.
- An open component set shows its variant dropdowns right under the card, and the card's **picture follows the chosen variant**.
- An **Add to comp** button under the open card places the chosen variant. Clicking a card never places anything.
- Placement itself is unchanged from ADR-0005: one group named `Name / Variant (vN)` at comp centre, selected, hierarchy kept.

## Consequences
- Placing takes two clicks (open, Add to comp) instead of one; in return nothing is placed by accident.
- Escape can't close a card, because Cavalry doesn't pass key presses to script panels (see [knowledge](../knowledge/cavalry-api.md)). Clicking the card again is the only way to close it.
- One column shows fewer components per screen than a grid; search and the page filter carry more of the load.
- The separate picker and its Place/Close buttons are gone. "Show more" still adds the next 60 cards.

## Alternatives considered
- **Keep the grid and shorten names:** names were the main way designers told components apart.
- **Keep click-to-place and open the picker on another click:** still places by accident.
- **Several cards open at once:** harder to see which dropdowns belong to which card, and the Add to comp target becomes ambiguous.
