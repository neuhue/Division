# 0012. Release Division under the MIT licence

- **Status:** Accepted
- **Date:** 2026-12-07
- **Deciders:** John

## Context
Division is moving to a public GitHub account and will be made public as a portfolio piece. Code on GitHub with no licence is "all rights reserved": people can read it, but nobody may legally use, copy or change it. The PRD left this open as question Q1 ("closed internal tool, or open source?"). Going public answers the first half; we still had to pick a licence.

## Decision
Division is released under the **MIT licence**, copyright **neuhue** (the public GitHub account), in a `LICENSE` file at the repo root. `package.json` says `"license": "MIT"`.

The fixture and demo libraries in `fixtures/` are made-up shapes and ship under the same licence. Fuyu House DS, which appears in reports and screenshots, is the author's own design system; showing it there does not licence the design system itself.

## Consequences
- Anyone can use, change and redistribute Division, including in paid work, as long as they keep the copyright notice. That is the point for a portfolio tool people should be able to try.
- No warranty: the licence text says so, which suits a free tool.
- Contributions arrive under the same licence by default (GitHub's terms: inbound = outbound), so no contributor agreement is needed.
- Anyone can fork it, including into a paid product. We accept that.
- The copyright line uses the account name, so the author's full name isn't required anywhere in the repo.

## Alternatives considered
- **No licence (all rights reserved):** keeps every right, but nobody could legally try the tool, which defeats a public portfolio repo.
- **Apache 2.0:** adds an explicit patent grant and a NOTICE file. More text for little gain on a small script tool.
- **GPL-3.0:** forks must stay open source. Stronger protection, but it puts off teams who would use it at work, and the PRD's audience is studio motion designers.
