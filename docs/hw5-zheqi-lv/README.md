# HW5: Custom Skill + MCP Integration (evidence index)

_Individual assignment, Zheqi Lv. All of this is my own work, and all of it is in **new files**. No
existing file in the repo was changed (see [What I didn't touch](#what-i-didnt-touch))._

| Part                   | What I built                                                                                                                                                                        | Where                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1. Custom skill (50%)  | **`/standup [since] [until]`**: writes my async standup (a Project 3 requirement: 3+ per sprint per partner) from my own GitHub activity and local work, with a link for every item | [`.claude/skills/standup/`](../../.claude/skills/standup/)                |
| 2. MCP (35%)           | **GitHub's official MCP server**, read-only, in my local scope, with the token taken from `${GITHUB_PAT}` at connect time                                                           | [setup and demo](./mcp-github.md), [`github-mcp.json`](./github-mcp.json) |
| 3. Retrospective (15%) | 1–2 pages                                                                                                                                                                           | [`retrospective.md`](./retrospective.md)                                  |

## Part 1: custom skill

| Requirement                                   | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Skill file with metadata in `.claude/skills/` | [`SKILL.md`](../../.claude/skills/standup/SKILL.md). Frontmatter: `name`, `description`, `argument-hint`, `disable-model-invocation: true` (only a person starts it) and `allowed-tools` (five read-only GitHub MCP tools and single `git`/`date`/`ls`/`prettier` commands)                                                                                                                                                         |
| Clear instructions, constraints, behaviour    | Steps 0–4 (who/where/timezone → period in local time → gather, with exact queries → Next and Blockers → write). Then **Constraints**: only my own work, never summarise or judge a teammate's, don't invent, read-only, no emails or tokens. Then **Done when**                                                                                                                                                                     |
| Tested on at least 2 real tasks               | **Task 1:** my standup for Nov 23–24, the HW4 sprint (run 1 with v1, run 2 with v2 on the same input). **Task 2:** today's standup, `/standup` with no arguments (run 3, v2). Each run was a fresh headless session given only the slash command                                                                                                                                                                                    |
| v1 → v2 iteration (what changed and why)      | [`CHANGELOG.md`](../../.claude/skills/standup/CHANGELOG.md): six changes, each with what run 1 did, the v2 change and the result in runs 2–3, plus v3 candidates. v1 is kept unchanged in [`SKILL.v1.md`](../../.claude/skills/standup/SKILL.v1.md)                                                                                                                                                                                 |
| Session logs                                  | [Run 1 (v1)](./session-logs/run1-v1-sprint1.md), [run 2 (v2, same input)](./session-logs/run2-v2-sprint1.md), [run 3 (v2, today)](./session-logs/run3-v2-today.md). ⚠️ marks a v1 problem, ✅ a v2 change working, 🔌 the MCP server, 🔍 a v3 candidate                                                                                                                                                                             |
| The skill's real output                       | [`runs/run2-v2-output.md`](runs/run2-v2-output.md) (run 2), [`runs/run3-v2-output.md`](runs/run3-v2-output.md) (run 3), and v1's output for comparison in [`runs/run1-v1-output.md`](./runs/run1-v1-output.md). The runs wrote to the skill's default folder, `docs/standups/Lildonk/`. I moved the files here because they are HW5 test outputs, and the team records Project 3 standups as comments on the sprint's standup issue |

v1 → v2 in numbers:

| Measure                            | Run 1 (v1)                          | Run 2 (v2, same input)           | Run 3 (v2, today)                          |
| ---------------------------------- | ----------------------------------- | -------------------------------- | ------------------------------------------ |
| Permission denials                 | 2                                   | **0**                            | **0**                                      |
| Answer-key items found (8)         | 8                                   | 8 (7 named, 1 in linked commits) | n/a: nothing on GitHub (correct)           |
| Day boundaries                     | UTC, so "nothing on Nov 23" (wrong) | local → UTC                      | local → UTC, starts after the last standup |
| Invented plan in Next              | yes                                 | no                               | no                                         |
| Done bullets (sub-bullets)         | 2 (10)                              | 2 (0)                            | 4 (0)                                      |
| Teammate work summarised or judged | none                                | none                             | none                                       |
| Tool calls · minutes · cost        | 19 · 2.2 · $0.91                    | 18 · 1.5 · $0.74                 | 25 · 1.2 · $0.79                           |

## Part 2: MCP integration

| Requirement                      | Evidence                                                                                                                                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configured with `claude mcp add` | `claude mcp add --transport http --scope local github https://api.githubcopilot.com/mcp/ -H 'Authorization: Bearer ${GITHUB_PAT}' -H 'X-MCP-Toolsets: context,repos,pull_requests,issues' -H 'X-MCP-Readonly: true' -H 'X-MCP-Lockdown: true'`                                |
| Working configuration            | `claude mcp get github` → `Status: ✔ Connected` (output in the [setup doc](./mcp-github.md)). The same entry as JSON is in [`github-mcp.json`](./github-mcp.json). Without the token it fails safely with "Missing environment variables: GITHUB_PAT"                         |
| A complete task using MCP        | My two real standups: run 2 made **9** MCP calls and run 3 made **11** (`get_me`, `list_commits`, `search_pull_requests`, `search_issues`, `pull_request_read`), each turned into a linked standup ([demo](./mcp-github.md#demonstration-two-real-standups-from-github-data)) |
| Setup docs (how to reproduce)    | [`mcp-github.md`](./mcp-github.md): prerequisites, the command, the token, verification, what each header does, why local scope, what MCP enabled compared with `gh`, and gotchas                                                                                             |

## How to reproduce the runs

```bash
# one-time: the MCP server (see mcp-github.md)
claude mcp add --transport http --scope local github https://api.githubcopilot.com/mcp/ \
  -H 'Authorization: Bearer ${GITHUB_PAT}' -H 'X-MCP-Toolsets: context,repos,pull_requests,issues' \
  -H 'X-MCP-Readonly: true' -H 'X-MCP-Lockdown: true'

export GITHUB_PAT="$(gh auth token)"
claude -p "/standup 2026-11-23 2026-11-24" --permission-mode acceptEdits --output-format json  # runs 1 and 2
claude -p "/standup" --permission-mode acceptEdits --output-format json                       # run 3

# session logs (the JSON result's session_id names the transcript)
python3 -I docs/hw5-zheqi-lv/session-logs/render_log.py \
  ~/.claude/projects/<project>/<session_id>.jsonl docs/hw5-zheqi-lv/session-logs/notes/run2.json
```

All runs used Claude Code 2.1.331 and Claude Opus 5.5, on 2026-12-07. Run 1 used `SKILL.v1.md`'s
content as `SKILL.md`. My renderer, [`render_log.py`](./session-logs/render_log.py), scrubs home
paths, emails and tokens. It also leaves out PR and review bodies and, in run 3, two results that
listed other people's activity.

## What I didn't touch

- **No existing file in the repo changed.** `.mcp.json`, `.claude/settings.json`, `.gitignore`,
  `.prettierignore`, all source code, the existing skill and all other docs are as they were on
  `main` (`478f098`).
- **Nothing was written to GitHub.** The MCP server is read-only, and no issue, PR, review or comment
  was created.
- **Local only, not in the repo:** the MCP entry in my `~/.claude.json` (local scope) and
  `.claude/settings.local.json` (git-ignored, written by Claude Code's approval prompt).

New files: `.claude/skills/standup/{SKILL.md, SKILL.v1.md, CHANGELOG.md}` and everything under
`docs/hw5-zheqi-lv/`.
