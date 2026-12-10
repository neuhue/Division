# 0010. Show thumbnails from copies named with the design's hash

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** John (merged #49; accepted 2026-12-07, when merging #55)

## Context
The exporter writes a component's thumbnail to the same path on every export; only the picture inside the file changes. Cavalry keeps the pictures it has loaded by file path, so after a re-export the panel kept showing the old thumbnail until Cavalry restarted (#47).

## Decision
The panel shows a **copy** of each thumbnail in Cavalry's temp folder (`division-thumbs/`), with the component's `hash` in the copy's file name. A changed design has a new hash, so a new name that Cavalry has never loaded. If there is no hash, or the copy fails, the panel falls back to the cached file. The cache itself is never changed.

## Consequences
- Refresh shows new pictures straight away, with no manifest or exporter change.
- Old copies stay in the temp folder until the system clears it. Each is a small PNG.
- This fixes the panel only. Any other reader of the cache that caches images by path needs the same trick.
- Not yet checked live in Cavalry after a real re-export; tested with unit tests.

## Alternatives considered
- **Exporter writes hash-named thumbnails into the cache:** changes asset paths in the manifest and makes orphan cleanup do more work; a bigger change for a display problem.
- **Ask Cavalry to reload images:** no API for it.
