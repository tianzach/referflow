# Sprint 1 planning (Nov 22 – Dec 6)

> Reconstructed on 2026-12-07 from the GitHub issues, PRs and session logs. At the time, the split
> was agreed between the partners at the start of HW4 and HW5 and not written up as a sprint doc.
> This file records it so the sprint history is complete. Nothing here was planned after the
> fact.

## Goal

Lay down the domain core of ReferFlow with strict TDD, and set up the Claude Code workflow the
rest of the project uses: `CLAUDE.md`, permissions, CI, a custom skill and an MCP server.

## Backlog

| Issue                                                  | What                                                         | Owner  | PR                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------ | ------ | ---------------------------------------------------- |
| [#1](https://github.com/tianzach/referflow/issues/1)   | Prisma schema, db client, request input validation           | Zichen | [#4](https://github.com/tianzach/referflow/pull/4)   |
| [#2](https://github.com/tianzach/referflow/issues/2)   | Request status machine (TDD)                                 | Zichen | [#5](https://github.com/tianzach/referflow/pull/5)   |
| [#3](https://github.com/tianzach/referflow/issues/3)   | Referrer quota and duplicate-request guard (Plan mode + TDD) | Zheqi  | [#6](https://github.com/tianzach/referflow/pull/6)   |
| HW4 docs                                               | Evidence index, reflection, session logs                     | both   | [#7](https://github.com/tianzach/referflow/pull/7)   |
| [#8](https://github.com/tianzach/referflow/issues/8)   | `/tdd-issue` skill v1 → v2                                   | Zichen | [#14](https://github.com/tianzach/referflow/pull/14) |
| [#9](https://github.com/tianzach/referflow/issues/9)   | Access policy functions (via `/tdd-issue` v1)                | Zichen | [#12](https://github.com/tianzach/referflow/pull/12) |
| [#10](https://github.com/tianzach/referflow/issues/10) | Validate AI assistant output (via `/tdd-issue` v2)           | Zichen | [#13](https://github.com/tianzach/referflow/pull/13) |
| [#11](https://github.com/tianzach/referflow/issues/11) | Landing page + first Playwright E2E via Playwright MCP       | Zichen | [#15](https://github.com/tianzach/referflow/pull/15) |
| HW5 docs                                               | Evidence index, retrospective, README                        | Zichen | [#16](https://github.com/tianzach/referflow/pull/16) |

Reviews: Zheqi reviewed PR #5 and Zichen reviewed PR #6, both with C.L.E.A.R.

HW5 was an individual assignment, so issues #8–#11 were owned by one partner.
