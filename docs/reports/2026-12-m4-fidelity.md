# Fidelity report: every Fuyu component (M4, 2026-12-07)

- **Issue:** #60 (ROADMAP M4 item 1, M2 item 6)
- **Library:** Fuyu Design System v8 in John's cache, **132 components**
- **v1.0 target:** at least 90% place with no visible difference at 100% zoom
- **Result today:** **52 of 132 (39%)** match. Three causes explain every miss; each now has its own issue.

## How it was measured

Repeatable, no dependencies, in `scripts/fidelity/`:

1. `make-cavalry-script.mjs` builds a Cavalry script that places each component **exactly as the panel does**
   (it copies the panel's `hoistTextPositions`, `drawShadows` and `blurShadows`), in a scratch composition the size
   of the component's SVG, renders it with `api.renderPNGFrame` at the size of the Figma thumbnail (128 px high),
   records what landed at the comp root, then deletes everything it made.
2. `compare.mjs` judges each pair the way a designer would at 100% zoom on a Retina screen. Both pictures are
   shrunk to twice the component's size and laid over white (Cavalry renders on a white comp here). A component
   **passes** when all three hold:
   - **Pixels:** under 1% of pixels differ, after a light blur, where a pixel matches if something within 1 px in the
     other picture is within 40/255 on every channel. This forgives the two apps' different text anti-aliasing.
   - **Ink:** the pictures' mean distance from white differs by under 0.75/255 on every channel. A heavier font or a
     border drawn twice as thick adds ink; a half-pixel shift doesn't.
   - **One group:** nothing else lands at the comp root.

   For each miss it writes a picture: Figma on top, Cavalry in the middle, differing pixels in red at the bottom.
   The settings were chosen by checking pairs by eye; see "How far to trust the numbers".

To re-run (Cavalry open, a scratch composition made, its id in place of `compNode#2`):

```
node scripts/fidelity/make-cavalry-script.mjs cache /tmp/fid compNode#2 > /tmp/fid/place.js
# in Cavalry: (0, eval)(api.readFromFile("/tmp/fid/place.js"))
node scripts/fidelity/compare.mjs cache /tmp/fid
```

## Results by page

| Page | Match | Of |
| --- | --- | --- |
| Icon | 13 | 13 |
| File Upload | 6 | 7 |
| Button | 21 | 60 |
| Input Field | 8 | 20 |
| Loading | 2 | 6 |
| Segmented Control | 2 | 10 |
| AI Chat | 0 | 16 |
| **All** | **52** | **132** |

Every component with none of the three problems below matches (35 of 35), including the focus rings fixed in M2.

## What's wrong

| Cause | Components that have it | Of those, match | Issue |
| --- | --- | --- | --- |
| **Text weight ignored.** `font-weight="500"` (Medium) is placed as Regular. | 76 | 17 | #65 |
| **Inside strokes twice as thick.** Figma exports an inside stroke as a ring twice the width, cut in half by a `<mask>`; Cavalry ignores the mask. | 61 | 12 | #66 |
| **Clipped frames.** `clip-path` leaves a stray "Clip" shape at the comp root, outside the placed group, and clips nothing. Multi-line text in the same components loses lines. | 10 | 0 | #67 |

Many components have more than one cause, so the counts overlap. Where a cause "matches", the difference is too
small for the test to catch (see below), not absent.

**Text weight** (Button / Primary, Small): Figma's Medium label (top) is lighter in Cavalry (middle).

![Text weight](img/m4-fidelity-text-weight.png)

**Inside stroke** (Icon Button / Secondary, Small): the 1 px border comes out 2 px and half of it outside.

![Inside stroke](img/m4-fidelity-inside-stroke.png)

**Clip and multi-line text** (Chat Message / Assistant): the first line of the message is missing, the second is
in the wrong place, and two "Clip" shapes are left at the comp root.

![Clip and multi-line text](img/m4-fidelity-clip-multiline.png)

## Correction to earlier notes

`docs/knowledge/cavalry-api.md` said `<mask>` inside-stroke borders import fine (M1.5). On today's Fuyu they don't:
every component whose only problem is a masked stroke differs. The knowledge file is corrected.

## What would reach the target

- Text weight (#65): measured with the fix in place, **79 of 132 (60%)**. 32 of the 33 components whose only
  problem was weight now match; the last differs in its focus ring's edge, not its text.
- Inside strokes (#66): every component left failing except the 10 clipped ones has a masked border, so fixing it
  should reach **about 92%**, which meets the v1.0 target.
- Clipped frames (#67): the rest.

Each fix re-runs this report.

## How far to trust the numbers

The test was tuned by looking at pairs: components with none of the three causes all pass (35 of 35); every
component whose only problem is a doubled border fails (16 of 16); and buttons whose text weight was fixed pass,
with their Figma and Cavalry pictures overlapping to within a fraction of a pixel.

Its blind spot is a **thin, light border on a large component next to small text** (Input Field Default, Segmented
Control): a border 1 px too thick there adds too little ink across the whole picture to count. Before the weight fix,
too-light text in those components even made up for the too-heavy border, so a few of them "passed" by accident
and fail now that the text is right. So the test reads a little high until #66 is fixed; the causes, not just the
score, decide what is done.

## Not covered

- Gradients, images and blend modes: Fuyu v8 has none, so they are untested. A second library would be needed.
- Fonts missing on a designer's machine (a PRD risk): this ran on John's Mac, where every Fuyu font is installed.
- Animation-relevant structure (layer names, grouping) is only checked for "one group"; names were not compared.
