# HW5: Custom Skill + MCP Integration (evidence index)

_Individual assignment, Zichen Tian. Everything is in this repo. Commits and PRs are linked by
number. After merging, `git log --oneline --graph` shows each step._

| Part                   | What I built                                                                                                                         | Where                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| 1. Custom skill (50%)  | **`/tdd-issue <issue#> [--auto]`**: takes a GitHub issue from acceptance criteria to a PR with strict red → green → refactor commits | [`.claude/skills/tdd-issue/`](../../.claude/skills/tdd-issue/), issue #8, PR #14          |
| 2. MCP (35%)           | **Playwright MCP** (`@playwright/mcp@0.0.86`) at project scope: Claude drives a real browser against the running app                 | [`.mcp.json`](../../.mcp.json), [setup and usage](./mcp-playwright.md), issue #11, PR #15 |
| 3. Retrospective (15%) | 1–2 pages                                                                                                                            | [`retrospective.md`](./retrospective.md)                                                  |

## Part 1: custom skill

| Requirement                                   | Evidence                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Skill file with metadata in `.claude/skills/` | [`SKILL.md`](../../.claude/skills/tdd-issue/SKILL.md): frontmatter `name`, `description`, `argument-hint`, `disable-model-invocation` (it creates branches and commits, so only a person can start it)                                                                                                                                                 |
| Clear instructions, constraints, behaviour    | Numbered steps 0–8, a table of the exact commands it may run, a **Constraints** section (no implementation in red commits, never weaken a test, pure domain code, no permission edits, never push to `main`) and a **Done when** section                                                                                                               |
| Tested on at least 2 real tasks               | **Run 1:** v1 on #9, access policy functions → PR #12 ([log](../session-logs/2026-12-04-hw5-tdd-issue-v1-issue9.md)). **Run 2:** v2 on #10, AI output validation → PR #13 ([log](../session-logs/2026-12-04-hw5-tdd-issue-v2-issue10.md)). Both are real Project 3 features, and each was run by a fresh headless session given only the slash command |
| v1 → v2 iteration (what changed and why)      | [`CHANGELOG.md`](../../.claude/skills/tdd-issue/CHANGELOG.md): eight changes, each with what run 1 did, the v2 change and the run 2 result, plus a v1 vs v2 table. The frozen v1 is in [`versions/v1.md`](../../.claude/skills/tdd-issue/versions/v1.md). Commits: `7340c7b` (v1) → `935fe62` (v2)                                                     |
| Session logs / screenshots                    | The two annotated session logs above (⚠️ marks a v1 problem, 🛑 the v2 checkpoint, 🧬 a mutation check)                                                                                                                                                                                                                                                |

What changed from v1 to v2, in numbers:

| Measure                                     | Run 1 (v1) | Run 2 (v2)                        |
| ------------------------------------------- | ---------- | --------------------------------- |
| Permission denials                          | 7          | 2 before the checkpoint, 0 after  |
| Behaviour decisions settled before any test | 0          | 4                                 |
| Mutation checks (gaps found)                | none       | 12 (1 gap → extra test `c18952a`) |
| Open questions left in the PR               | 2          | 0                                 |
| Cost per issue (API list price)             | ≈ $2.60    | ≈ $8.20                           |

## Part 2: MCP integration

| Requirement                      | Evidence                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configured with `claude mcp add` | `claude mcp add --scope project playwright -- npx -y @playwright/mcp@0.0.86 --isolated --allowed-origins "http://localhost:3000;http://127.0.0.1:3000" --output-dir .playwright-mcp` wrote [`.mcp.json`](../../.mcp.json) (commit `601c2f4`)                                                                                                                                           |
| Working configuration            | `.mcp.json` is shared with the repo. `.claude/settings.json` pre-approves the server (`enabledMcpjsonServers`) and allows its tools. `claude mcp list` output and the tool list are in the [setup doc](./mcp-playwright.md)                                                                                                                                                            |
| A complete task using MCP        | Issue #11: replace the template home page with a ReferFlow landing page. The agent audited the old page through MCP, rebuilt it, checked it again in the browser (accessibility tree, console, 375 px width, computed styles), then turned the checks into the first Playwright E2E spec and a CI job. PR #15, [session log](../session-logs/2026-12-04-hw5-playwright-mcp-issue11.md) |
| Setup docs (how to reproduce)    | [`mcp-playwright.md`](./mcp-playwright.md): prerequisites, the one command, what each flag does, how to verify, troubleshooting, and what MCP made possible                                                                                                                                                                                                                            |
| Screenshots                      | Taken **by the agent through MCP**: [before](./screenshots/mcp-01-before.png), [desktop](./screenshots/mcp-02-desktop.png), [mobile 375 px](./screenshots/mcp-03-mobile.png)                                                                                                                                                                                                           |

## How the runs were made (reproducible)

Each test is a fresh headless Claude Code session (2.1.330, Opus 5.5) started in the repo, using only
the project's own permissions:

```bash
claude -p "/tdd-issue 9" --permission-mode acceptEdits --output-format json        # run 1 (v1)
claude -p "/tdd-issue 10" --permission-mode acceptEdits --output-format json       # run 2 (v2), stops at the checkpoint
claude --resume <session-id> -p "go. Zichen accepted …" --permission-mode acceptEdits  # run 2, after my decisions

# MCP demo, in the git worktree ../Project3-11-landing with `npm run dev` on :3000
claude -p "Work on GitHub issue #11 … use [Playwright MCP's] browser tools as your eyes …" --permission-mode acceptEdits
```

The MCP session picks up the server from the committed `.mcp.json`. It's approved by
`enabledMcpjsonServers` in `.claude/settings.json`, so no extra flag is needed. The full prompt is the
first entry of the [MCP session log](../session-logs/2026-12-04-hw5-playwright-mcp-issue11.md).

The JSON result reports `permission_denials`, cost and turns, and those numbers are the "Run" columns
above. Transcripts are rendered with
[`scripts/render-session-log.py`](../../scripts/render-session-log.py), which strips home paths,
emails and auto-memory contents.
