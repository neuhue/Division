# Fixtures

Small, made-up component libraries for tests and demos. No proprietary designs.

| Folder | What |
| --- | --- |
| `library-basic/` | 3 components: a `Button` set with 2 variants (page *Components*) and a standalone `Avatar` (page *Identity*). |
| `library-basic-v2/` | The same components as `division-manifest@2` (draft, [ADR-0006](../docs/adr/0006-manifest-v2-variables-and-styles.md)): adds a light/dark colour collection, aliases, a number variable, and paint, text and effect styles. |
| `demo-library/` | **Try Division without Figma.** 15 components on 3 pages: `Button` (Size × Style, 4 variants), `Tag` (3 tones), `Toggle` (On, Off) and a `Card` on *Components*; an `Icon / …` folder of 4 icons on *Icons*; an `Avatar` on *Identity*. Shapes only, no text, so nothing depends on fonts. Preview: [docs/media/demo-library.png](../docs/media/demo-library.png). |

Each fixture is laid out exactly like the bridge's `cache/` after an export: `manifest.json` plus the
`assets/` it points to. Paths and `hash` values match what the Division Exporter would produce
(`test/contract/fixtures.test.mjs` checks this with the exporter's own `slug` and `hash`).

## Try the panel without Figma

```bash
node bridge/server.mjs                  # in one Terminal window
node scripts/load-fixture.mjs           # in another: sends library-basic through the bridge
```

Then click *Refresh* in the Division panel.

For the bigger demo library, run `npm run demo` (or `node scripts/load-fixture.mjs fixtures/demo-library`) instead.

## Adding a fixture

1. Make a folder `fixtures/<name>/` with `manifest.json` and `assets/`.
2. Name assets the way the exporter does: `assets/<page-slug>/<name-slug>[--<variant-slug>]-<id>.svg|png`.
3. Set each `hash` to the exporter's hash of the SVG text. Run `npm test`; the contract test tells you the expected value.
4. `library-hard/` (gradients, masks, text, effects, 200+ variants) is planned for M2.
