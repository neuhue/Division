# M4 performance pass: a 1,000-component library

- **Date:** 2026-12-07
- **Issue:** #59 (ROADMAP M4 item 5, PRD US-3: "library shows within 2 s for 1,000 components")
- **Machine:** John's Mac, Cavalry 2.x, macOS
- **Result:** **passes.** The first cards show about 30 ms after the panel's script starts, and the first page of 60 cards is built in about 120 ms. One layout bug found and fixed.

## How it was measured

1. `node scripts/make-big-library.mjs <temp folder>` wrote a made-up library of 1,000 components
   (about half are variants of sets, a quarter are `Icon / Name` icons, the rest stand alone, over six pages).
   The panel groups them into **289 cards**.
2. `scripts/install-panel.sh --cache <temp folder>` pointed the panel at it. A copy of the panel with timing marks
   (`Date.now()` written to a temp file) was opened from the Scripts menu. The marks are measured from the first
   line of the script, so Cavalry's own time to start a script panel isn't included; it isn't noticeable by eye.
3. The pure work (grouping, searching) was also timed in Node (`test/unit/big-library.test.mjs`).
4. Afterwards the panel was reinstalled against the real cache.

## Numbers

| Step | Time |
| --- | --- |
| Read and parse `manifest.json` (Node) | < 1 ms |
| Group 1,000 components into 289 cards (Node) | < 1 ms |
| Four searches over 289 cards (Node) | about 2 ms |
| Panel: script start to first 12 cards built | 19 ms |
| Panel: window shown | 31 ms |
| Panel: first page (60 cards) built, a few cards per tick | 116 ms |
| Panel: "Show 60 more" | about 160 ms |
| Panel: each search keystroke (re-render, first 12 cards) | 10 to 40 ms |

First open copies each card's thumbnail once (ADR-0010); these numbers include those copies.

## What was found

- **Bug, fixed:** when "Show 60 more" appears under the list, the tick strip beside the list (fixed height, #53)
  pushed the status line out of the bottom of the panel. The strip now gets shorter while the button shows
  (`MORE_BUTTON`). Tested live and in `panel-tick.test.mjs`.
- No speed changes needed. Building cards a few at a time (M3) keeps the panel responsive, and only the first 60 cards are built until asked.

## Not measured

- The comp scan for placed copies (#57, PR #62) on a very large scene. It walks the open composition on open and Refresh; worth timing on a real pilot scene.
- Windows.
