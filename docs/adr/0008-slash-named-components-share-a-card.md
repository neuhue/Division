# 0008. Components named "Folder / Name" share one card

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** John (merged #46; accepted 2026-12-07, when merging #55)

## Context
Figma libraries often keep icons as standalone components named with slashes, such as `Icon / Camera` and `Icon / Arrow Right`, instead of as one component set with variants. Shown one card each, they flooded the panel (Fuyu has dozens of icons) and buried the real components.

## Decision
- Standalone components whose names have a folder part (`Folder / Name`) are shown as **one card per folder and page**, like a component set. The card is named after the folder, and its dropdown is named after the folder's last part (Icon) with the names as choices (Arrow Right, Camera, Upload…).
- This applies only when a page has **two or more** components in the same folder; a lone `Folder / Name` stays its own card.
- Nothing changes in Figma or in the manifest. The panel groups them when it reads the library; search such as `icon=camera` works as for real variants.
- Placement uses each component's own SVG, so a placed icon is the same as before.

## Consequences
- No naming changes are needed in the designers' Figma files.
- The grouping is a panel convention, not part of `division-manifest@1`. Another reader of the manifest (for example a future After Effects adapter) would need to copy the rule to get the same view.
- A library that uses slashes for something other than folders gets grouped too. None seen so far.

## Alternatives considered
- **Ask designers to turn icon folders into component sets in Figma:** extra work in every library, outside our control.
- **Group in the exporter and add it to the manifest:** a contract change with a format bump for what is only a display choice.
