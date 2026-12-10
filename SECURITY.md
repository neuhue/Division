# Security

Division runs entirely on the user's computer. The one network-facing part is the local bridge.

## Threat model (short)

| Asset | Threat | Control |
| --- | --- | --- |
| User's filesystem | A request writes outside the cache (path traversal) | `safeJoin` rejects any path that resolves outside `cache/`. **Never remove.** |
| User's filesystem / cache | A web page in the user's browser POSTs to `127.0.0.1:7777` and fills the cache with junk or large files | `/export` and the batch routes (`/export/batch/...`) need the per-install token (`X-Division-Token`), created on the bridge's first run in `~/Library/Application Support/Division/bridge-token` (mode 600, never in the repo) and pasted once into the plugin. Requests with any `Origin` other than the plugin's `null` are refused (403); CORS allows only `null`. A sandboxed iframe on a web page also has a `null` origin, which is why the token is required as well. |
| User's privacy | A page reads `/health` to learn the cache path (home folder name) | `/health` includes the cache path only for non-browser callers (no `Origin`). |
| Machine | Bridge reachable from the local network | Binds to `127.0.0.1` only. **Never change to `0.0.0.0`.** |
| Machine | Huge request exhausts memory | 300 MB body cap (`DIVISION_MAX_BYTES`). Over the cap: `413` straight away when the size is declared, or as soon as the streamed body passes it; the body is not kept. |
| Design IP | Proprietary library assets committed or shared | `cache/` is git-ignored; fixtures contain no proprietary designs; agents must not paste exports into issues. |
| Cavalry | Malicious SVG | SVGs come only from the user's own Figma export through the bridge. Cavalry's importer parses them. |

## Release checklist

- [ ] Bridge binds to loopback only.
- [ ] Token/origin check enabled (from M1.5; covered by `test/integration/security.test.mjs`).
- [ ] `safeJoin` covered by tests including `../`, absolute paths and symlinks.
- [ ] No secrets, tokens or absolute user paths in the repo.
- [ ] Figma plugin `networkAccess` allows only the bridge.

## Reporting a vulnerability

Email the maintainer privately (address in the repo's GitHub profile) instead of opening a public issue. Expect an acknowledgement within 3 working days.
