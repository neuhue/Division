# AI-Assisted Development Workflow

| | |
| --- | --- |
| **Owner** | John |
| **Last updated** | 2026-12-06 |
| **Applies to** | Everyone: humans, AI agents, and humans working with AI agents |

Division is built with AI agents (Claude Code and others) doing a large share of the implementation, research and review. This document says how that works so that the output is safe, reviewable and resumable by anyone.

**The short version:** agents work from issues, on branches, through pull requests, inside the rules in [`CLAUDE.md`](../CLAUDE.md). A named human approves every merge.

---

## 1. Principles

1. **Humans own outcomes.** An agent can write, test and open a PR. A human reviews and merges it, and is accountable for it.
2. **The repo is the memory.** Anything an agent learns that the next person or agent needs goes into the repo (docs, `knowledge/`, ADRs, code comments), not only into a chat, a project memory, or someone's head.
3. **Small, verifiable units.** One issue, one branch, one PR, one concern. An agent's task must be checkable by a test, a script, or a demo.
4. **Evidence over assertion.** A PR says how it was verified (commands run, output, screenshot). "Should work" is not evidence.
5. **Disclose AI involvement.** Commits made with an agent carry a `Co-Authored-By:` trailer naming the model.

## 2. Context files: what agents read

| File | Purpose | Who updates it |
| --- | --- | --- |
| [`CLAUDE.md`](../CLAUDE.md) | Primary agent brief: scope rule, architecture, current milestone, conventions, guardrails. Loaded automatically by Claude Code. | Anyone, by PR. Keep under ~150 lines. |
| [`AGENTS.md`](../AGENTS.md) | Pointer for other agent tools (Codex, Cursor, Copilot, Gemini) to the same rules. | Rarely. |
| [`docs/knowledge/`](knowledge/) | Verified facts about external systems (Cavalry API, Figma API quirks). Each fact says how it was verified and when. | Whoever verifies a fact. |
| [`docs/adr/`](adr/) | Why things are the way they are. Agents must not contradict an Accepted ADR without proposing a new one. | Humans accept; agents may draft. |
| [`docs/ROADMAP.md`](ROADMAP.md) | What to work on next. | Owner, each milestone. |

**Rule:** if an agent had to be told something twice, it belongs in one of these files.

## 3. The workflow

```
Issue (with acceptance criteria)
   │   label: agent-ready
   ▼
Agent picks it up ──► branch: <type>/<issue#>-<slug>   (one agent per branch / worktree)
   │
   ├─ 1. Read CLAUDE.md, the issue, linked ADRs and knowledge files
   ├─ 2. Plan (posted as an issue comment for M/L tasks)
   ├─ 3. Implement + tests
   ├─ 4. Verify (see §5) and capture evidence
   ▼
Draft PR (template filled, evidence attached, AI disclosed)
   │
   ├─ CI: syntax, tests, schema
   ├─ Optional: second agent runs a review pass (/code-review)
   ▼
Human review ──► changes requested ──► agent iterates
   │
   ▼
Human merges (squash). Agent updates knowledge/ and CHANGELOG in the same PR.
```

### 3.1 Writing an `agent-ready` issue

An issue is ready for an agent when it has:

- **Goal** in one sentence, and **why**.
- **Acceptance criteria** a machine or a quick demo can check.
- **Scope boundaries**: files or areas that may change, and anything explicitly out of scope.
- **Verification** method: which test, command, or Cavalry check proves it.
- **Size** S or M. L tasks are split first, or get a planning pass as their own issue.

The issue template [`agent_task.md`](../.github/ISSUE_TEMPLATE/agent_task.md) has these fields.

### 3.2 Running agents in parallel

- One agent per issue, each in its own branch or git worktree.
- Avoid two agents touching the same component in the same week. Areas follow the folders: `figma-plugin/`, `bridge/`, `cavalry-panel/`, `docs/`, schema.
- Contract changes (manifest, schema) are serialised: only one open PR at a time touches them.
- Long runs (full test suites, large exports) go to CI, not a chat session.

## 4. Guardrails (agents must follow; reviewers must check)

| Never | Why |
| --- | --- |
| Add code that modifies placed layers (re-sync, relink, auto-update) | [ADR-0001](adr/0001-sync-stops-at-placement.md) |
| Change the manifest shape without a format bump, schema update and fixture update | [ADR-0003](adr/0003-manifest-contract.md) |
| Remove or weaken `safeJoin` or bind the bridge to anything but `127.0.0.1` | [SECURITY.md](../SECURITY.md) |
| Commit `cache/`, real library exports, tokens, or absolute user paths | Privacy; portability |
| Guess a Cavalry API call | Use the Cavalry MCP (`search_api`, `get_api_function`, `preflight_script`) or mark the line `// VERIFY:` and say so in the PR |
| Skip, delete or weaken a test to get CI green | Integrity |
| Merge, force-push `main`, or mark an ADR Accepted | Human-only actions |
| Touch customer or proprietary design files outside a test fixture | Privacy |

## 5. Verification by area

| Area | How an agent verifies a change |
| --- | --- |
| Bridge | `node --check bridge/server.mjs`; `npm test`; curl POST against a temp cache (`DIVISION_CACHE=$(mktemp -d)`). |
| Manifest / schema | Validate every fixture against the schema in CI. |
| Figma plugin | Unit-test pure functions (hash, slug, variant parsing) in Node. UI and export need a human or computer-use run in the Figma desktop app with the fixture library; record a GIF or screenshot in the PR. |
| Cavalry panel | With Cavalry open and its MCP enabled: `preflight_script`, then run the script, place a fixture component, and check the layer tree. Snapshot in **comp mode** (layer snapshots of SVG groups render incorrectly). |
| Docs | Links resolve; examples match code. |

If an agent cannot verify something (no Cavalry available, no Figma), it says so in the PR under **Not verified**, and the PR gets the `needs-manual-test` label.

## 6. Tooling

| Tool | Use |
| --- | --- |
| **Claude Code** | Primary coding agent. Reads `CLAUDE.md`. |
| **Cavalry MCP server** (Cavalry › Preferences › enable MCP) | API search, docs, examples, preflight, running scripts and snapshots inside Cavalry. |
| **Figma MCP / computer use** | Inspecting the library file; running the exporter in the desktop app. |
| **`/code-review`** | Second-opinion review on a PR before a human looks at it. |
| **GitHub Actions** | CI. The source of truth for "tests pass". |

## 7. Prompts that work well here

Keep these as starting points; adapt them.

- **Implement an issue:** "Implement #N. Read CLAUDE.md and the linked ADRs first. Stay inside the scope listed in the issue. Verify using §5 of docs/AI_WORKFLOW.md and paste the evidence in the PR."
- **Spike:** "Time-box: ½ day. Answer the question in #N with evidence. Write findings to docs/knowledge/ with how each was verified. No production code changes."
- **Review:** "Review PR #N against CLAUDE.md guardrails and docs/AI_WORKFLOW.md §4. Report only correctness, scope and contract issues."
- **Handoff:** "Summarise the state of branch X for someone with no context: done, not done, how to verify, open questions. Put it in the PR description."

## 8. Review checklist for AI-authored PRs

- [ ] Change matches the issue's acceptance criteria and stays in scope.
- [ ] No guardrail in §4 is crossed.
- [ ] Evidence of verification is real (commands and output, not prose).
- [ ] New Cavalry or Figma API usage is confirmed or marked `VERIFY`.
- [ ] Tests cover the change and would fail without it.
- [ ] Docs, `knowledge/` and `CHANGELOG.md` updated where behaviour changed.
- [ ] Code is something a human could maintain without the agent.

## 9. Data and privacy

- Agents may read the repo and the fixture library. Real production library exports stay in `cache/` (ignored by git) and are not pasted into issues or chats beyond what is needed to debug.
- No credentials in prompts, issues or commits. The bridge token (M1.5) is generated per install and never committed.
