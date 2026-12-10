# 0002. Read Figma through a plugin and a local bridge

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** John

## Context
- Figma's Variables REST API is limited to Enterprise orgs, and image endpoints are rate-limited on View and Collab seats.
- Figma's Plugin API can read components and variables on every plan, but plugins cannot write to disk.
- Receiving `LIBRARY_PUBLISH` webhooks needs a hosted endpoint, which we don't want to operate for v1.
- Network access from a Cavalry UI script was unconfirmed at the time.

## Decision
A Figma development plugin exports components and posts them to a tiny zero-dependency Node server on `127.0.0.1:7777`, which writes them into a local cache folder. The Cavalry panel only reads files from that folder.

## Consequences
- Works on every Figma plan and offline. No accounts, tokens or servers to run.
- The user must start the bridge before exporting (installer and clear errors mitigate this).
- A local HTTP server is an attack surface; it must stay on loopback, write only inside the cache, and authenticate the plugin (see SECURITY.md).
- Publish detection is manual (Refresh) in v1.

## Alternatives considered
- **REST API with a personal access token:** blocked for variables on most plans; rate limits.
- **Plugin downloads a zip the user unpacks:** too many manual steps per publish.
- **Hosted relay with webhooks:** operational cost; revisit for v2.
