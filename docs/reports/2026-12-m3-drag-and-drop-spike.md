# M3 spike: drag-and-drop from the panel into the viewport

| | |
| --- | --- |
| **Issue** | #38 (ROADMAP M3 item 6) |
| **Time box** | ½ day; used about 1 hour |
| **Date** | 2026-12-06 |
| **Result** | Not possible as a real drop-at-the-cursor today. Keep click-to-place. |

## Question

Can a designer drag a component card out of the Division panel and drop it where they want it in the viewport?

## What the Script UI API offers

Checked in Cavalry's Script UI and API docs (via the Cavalry MCP) and live in Cavalry.

| Need | Available? | Notes |
| --- | --- | --- |
| Panel accepts drops | Yes | `ui.registerDragDropMimeType` + `ui.onDrop`, or per `ui.Container`. The panel can be a **drop target** only. |
| Panel starts a drag (drag source) | **No** | No `startDrag`, MIME data or drag pixmap API on any widget. `search_api("drag")` finds nothing. |
| Mouse events on a card | Yes | `Container.onMousePress/Move/Release`. |
| Know where the mouse was released | Partly | `onMouseRelease` **does fire when released outside the panel**, with a position relative to the container; with `widget.geometry()` that gives a point in Cavalry's window. |
| Turn a window point into composition coordinates | **No** | No API for the viewport's position, zoom or pan. |

## What was tried live

A throwaway probe panel (a `Container` with press/move/release handlers that wrote to a temp file) was opened from the Scripts menu, and a drag from it into the viewport was made with computer use. Log:

```
press {"x":69,"y":93} left geo {"x":454,"y":300,"width":240,"height":120,...}
release {"x":418,"y":60} left
```

The release arrived even though the pointer was over the viewport (x = 418 is past the container's 240 px width). Nothing appeared in the viewport, and no OS drag image was shown: Cavalry saw a mouse press and release, not a drag.

## Conclusion

- A true drag and drop (drag image, drop where you let go) **cannot be built** with today's Script UI API: there is no drag source and no way to map a window point to composition coordinates.
- A "pull a card out of the panel to place it" gesture **could** be faked with `onMouseRelease` outside the panel, but the component would still land at the composition's centre, not under the cursor. It would also mean replacing each card's `ImageButton` with a `Container`, and it would feel broken. Not recommended.
- Click-to-place stays. It already places a plain, editable copy at the composition centre and selects it, so it can be moved straight away.

## Recommendation

1. Keep click-to-place (the M3 fallback). No production code from this spike.
2. Ask Scene Group (Cavalry) for either a drag-source API for script UIs (e.g. `widget.startDrag(mimeType, data)` with the viewport accepting a script-defined drop), or viewport geometry (`api.viewportToWorld(x, y)`). If either ships, revisit; the release-position trick above would then be enough for drop-at-cursor.
3. Possible later improvement without new API: place at the centre of the **current selection** or of the visible area, if Cavalry exposes it. Not explored (out of the time box).

## Panel screenshots from the M3 test run (Fuyu library)

| Grid | Variant picker | No results |
| --- | --- | --- |
| ![Grid](img/m3-panel-grid.jpg) | ![Variant picker](img/m3-variant-picker.jpg) | ![No results](img/m3-no-results.jpg) |
