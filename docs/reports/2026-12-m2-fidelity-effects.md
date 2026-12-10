# Fidelity note: effects (M2, 2026-12-06)

Library: Fuyu Design System, version in John's cache on 2026-12-06 (105 components).

## What was wrong

Cavalry's `api.convertSVGToLayers` drops every SVG `<filter>`. Figma exports drop shadows (and focus rings, which are drop shadows with spread and no blur) as filters, so they vanished on placement. In Fuyu that's **17 of 105 components**: every *State=Focus* variant (Button, Icon Button, Input Field, File Upload).

| Effect in Fuyu | SVG filter primitives | Count |
| --- | --- | --- |
| Focus ring: 4 px orange outside a 2 px light gap (two spread shadows, no blur) | `feMorphology dilate`, `feOffset`, `feComposite out`, `feColorMatrix` | 17 |
| Drop shadow with blur | `feOffset`, `feGaussianBlur` | 0 |
| Inner shadow, layer blur, background blur | | 0 |

## Fix (#26)

Before import, the panel rewrites its temporary copy of the SVG (`drawShadows` in `cavalry-panel/Division.js`; the cached file is untouched):

- Each drop shadow becomes a group of copies of the filtered group's own filled shapes, in the shadow colour and opacity, moved by the offset.
- Spread becomes a stroke of twice the spread with round joins, which grows the shape by exactly the spread.
- Shadows go first inside the group, so they sit behind it, in Figma's order.
- A shadow with blur is named `Drop shadow (blur N)`; after import the panel attaches Cavalry's Fast Blur (`blurFilter`, amount 2 × stdDeviation) to it and renames it `Drop shadow`.

Result, comp-mode snapshot in Cavalry (scaled ×3; right-hand card is a synthetic blurred shadow, since Fuyu has none):

![Fuyu focus variants and a blurred shadow placed in Cavalry](img/m2-focus-rings-cavalry.png)

Matches the Figma PNG thumbnails for colour, width and order of both rings.

The panel's own `hoistTextPositions` + `drawShadows` + `blurShadows`, run in Cavalry on the cached *Button / Secondary, Medium, Focus* (scaled ×6):

![Button focus variant placed with the panel code](img/m2-focus-ring-placed.png)

## Known limits

- Only the filtered group's **direct-child filled shapes** are copied. Text, masked borders, unfilled strokes and nested groups don't cast a shadow. Right for Fuyu (each focus ring follows the component's background shape); a shadow under a lone icon or text would be missing.
- Shadow opacity below 1 with spread: the stroke and fill of the copy overlap, so the inner band is slightly darker. Hidden behind opaque shapes.
- Negative spread (`erode`) is ignored, and "show shadow behind transparent areas" isn't modelled: the shadow sits behind the whole shape.
- Fast Blur's `amount` vs Figma's blur radius is matched by eye on one synthetic case, not measured.
- Inner shadows, layer blur and background blur are still dropped. None in Fuyu today.

## Not yet covered by this note

Gradients, images and masks beyond inside strokes: Fuyu has none of the first two; see the M2 roadmap item 6 for a full report once `fixtures/library-hard/` exists.
