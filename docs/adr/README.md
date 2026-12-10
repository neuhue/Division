# Architecture Decision Records

An ADR records one significant decision: the context, what we chose, and what it costs us.
We write one when a choice is hard to reverse, affects more than one component, or will be questioned later.

| # | Title | Status | Date |
| --- | --- | --- | --- |
| [0001](0001-sync-stops-at-placement.md) | Sync stops at placement | Accepted | 2026-12-05 |
| [0002](0002-plugin-and-local-bridge.md) | Read Figma through a plugin and a local bridge | Accepted | 2026-12-05 |
| [0003](0003-manifest-contract.md) | The versioned manifest is the only contract | Accepted | 2026-12-05 |
| [0004](0004-panel-plain-js-no-build.md) | Panel is a single plain-JS file with no build step | Accepted | 2026-12-06 |
| [0005](0005-click-to-place.md) | Click-to-place is the v1 placement interaction | Superseded by 0007 | 2026-12-06 |
| [0006](0006-manifest-v2-variables-and-styles.md) | division-manifest@2 draft: variables and styles as data, behind a flag | Accepted | 2026-12-06 |
| [0007](0007-card-list-and-add-to-comp.md) | One column of cards that open in place; "Add to comp" places | Accepted | 2026-12-07 |
| [0008](0008-slash-named-components-share-a-card.md) | Components named "Folder / Name" share one card | Accepted | 2026-12-07 |
| [0009](0009-mark-the-open-card.md) | Mark the open card with a ring, a tint and a tick beside the list | Accepted | 2026-12-07 |
| [0010](0010-hash-named-thumbnail-copies.md) | Show thumbnails from copies named with the design's hash | Accepted | 2026-12-07 |
| [0011](0011-placed-copies-carry-a-source-note.md) | Placed copies carry a note of their source, read only to say "newer in Figma" | Accepted | 2026-12-07 |
| [0012](0012-mit-licence.md) | Release Division under the MIT licence | Accepted | 2026-12-07 |

## Process

1. Copy [template.md](template.md) to `NNNN-short-title.md` with the next number.
2. Open a PR with status **Proposed**. Tag the code owner.
3. On merge, set status to **Accepted**. ADRs are never edited after that except to mark them **Superseded by NNNN**.

AI agents may draft ADRs but must not mark one Accepted. A human merges it.
