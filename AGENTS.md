# AGENTS.md

Instructions for AI coding agents (Codex, Cursor, Copilot, Gemini, Claude and others).

The canonical agent brief is **[CLAUDE.md](CLAUDE.md)**. Read it first; everything there applies to you.
Then read [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md) for the workflow, guardrails and verification steps.

Non-negotiables, repeated here:

1. Never modify layers already placed in a composition ([ADR-0001](docs/adr/0001-sync-stops-at-placement.md)).
2. Never change the manifest shape without a format bump, schema and fixture update ([ADR-0003](docs/adr/0003-manifest-contract.md)).
3. Never weaken the bridge's `safeJoin` guard or bind it beyond `127.0.0.1`.
4. Never guess a Cavalry API call: verify it with the Cavalry MCP or mark it `// VERIFY:`.
5. Work on a branch, open a PR with evidence; a human merges.
6. Placing happens only from the **Add to comp** button, never from a card click ([ADR-0007](docs/adr/0007-card-list-and-add-to-comp.md)).
