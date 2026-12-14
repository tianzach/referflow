# Memory: CLAUDE.md and auto-memory

ReferFlow uses two layers of persistent context for Claude Code:

| Layer          | Where                                                                                  | Shared?           | Holds                                                                            |
| -------------- | -------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------- |
| Project memory | [`CLAUDE.md`](../../CLAUDE.md) + `@docs/PRD.md`, `@docs/architecture.md`, `@AGENTS.md` | yes, in git       | Stack, commands, architecture decisions, conventions, TDD rules, OWASP           |
| Auto-memory    | `~/.claude/projects/<project>/memory/` (`MEMORY.md` index + one file per fact)         | no, per developer | Status across sessions, workflow preferences, toolchain traps found the hard way |

`CLAUDE.md` is the team contract and changes through PRs (`git log -- CLAUDE.md`). Claude writes
auto-memory itself during a session. Each memory file holds one fact plus a **Why** and a
**How to apply** line. The `MEMORY.md` index is loaded at the start of every session, so a new
session (or one after `/clear`) knows where the project stands without being retold.

## How auto-memory was used

Index of the memories written so far (Zichen's machine, as of 2026-12-07; private details removed):

| Memory                      | Written    | What it changed in later sessions                                                                                                                                                     |
| --------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ReferFlow HW4 status        | 2026-11-22 | Who owns what in the pair, and "merge with merge commits, never squash, so red/green history survives". Every PR since #4 was merged that way.                                        |
| ReferFlow toolchain gotchas | 2026-11-23 | The npm mirror has no audit endpoint (so rely on CI's `npm audit`), and incremental `npm i` drops `@rolldown/binding-*` (move `node_modules` + lockfile aside, then a fresh install). |
| ReferFlow HW5 status        | 2026-12-04 | The PR merge order for HW5, the open follow-ups (#17, #18), and the rule that every file pushed to GitHub is in English.                                                              |
| ReferFlow P3 status         | 2026-12-07 | The P3 kickoff: open PRs, the proposed split with the partner, missing secrets, and which `claude` binary supports skills in headless runs.                                           |

## What goes where

The rule: a fact that matters to both partners goes into `CLAUDE.md` through a PR. A fact about one
machine or one person's in-flight work stays in auto-memory.

- **The rolldown native-binding trap** (incremental `npm i` drops `@rolldown/binding-*`, and Vitest
  fails with "Cannot find native binding") affects anyone who adds a dependency. It went into
  `CLAUDE.md` → Commands (commit `e4e096a`). The detail that _this_ machine uses an npm mirror
  where `npm audit` doesn't work stayed in auto-memory, since it is personal setup.
- **The writer/reviewer and worktree rules** decided in the P3 kickoff went into `CLAUDE.md` →
  Claude Code tooling (#19). Who is doing which P3 issue and which PRs are open is in-flight
  state, so it stayed in memory.
- **"Merge with merge commits, never squash"** began as a memory from HW4 and is now also in the
  [Definition of Done](../process/definition-of-done.md) (#20).

## What doesn't go into memory

Anything the repo already records (code structure, git history, the contents of `CLAUDE.md`), and
anything private: credentials, email addresses, raw output from MCP servers or connectors.
