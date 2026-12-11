# GitHub MCP server: setup and what it enables

_Zheqi Lv, HW5 Part 2._

My Claude Code sessions in ReferFlow are connected to
[GitHub's official MCP server](https://github.com/github/github-mcp-server) (the remote server at
`https://api.githubcopilot.com/mcp/`). It gives Claude typed tools for GitHub data: who I am
(`get_me`), commits filtered by author and date (`list_commits`), pull request and issue search
with GitHub's qualifier syntax (`search_pull_requests`, `search_issues`), and PR details such as
reviews and commits (`pull_request_read`).

I configured it **read-only** and in my **personal local scope**. The `/standup` skill reads my own
activity through it, and nothing it does can change anything on GitHub or in my teammate's setup.

## Setup (about 2 minutes)

Prerequisites: Claude Code 2.x (I used 2.1.331), and the GitHub CLI logged in (`gh auth status`)
with the `repo` scope. A fine-grained personal access token with read access to the repo works too.

1. **Add the server** from the repo root. Keep the single quotes, so the shell writes
   `${GITHUB_PAT}` literally instead of expanding it:

   ```bash
   claude mcp add --transport http --scope local github https://api.githubcopilot.com/mcp/ \
     -H 'Authorization: Bearer ${GITHUB_PAT}' \
     -H 'X-MCP-Toolsets: context,repos,pull_requests,issues' \
     -H 'X-MCP-Readonly: true' \
     -H 'X-MCP-Lockdown: true'
   ```

   Output:

   ```text
   Added HTTP MCP server github with URL: https://api.githubcopilot.com/mcp to local config
   File modified: ~/.claude.json [project: ~/Vibe P3/referflow]
   ```

   The same entry as JSON, for `claude mcp add-json github '<json>' --scope local`, is in
   [`github-mcp.json`](./github-mcp.json).

2. **Provide the token when you start Claude Code.** The config holds only the placeholder.
   Claude Code fills in `${GITHUB_PAT}` from the environment each time it connects:

   ```bash
   export GITHUB_PAT="$(gh auth token)"
   claude
   ```

3. **Verify it:**

   ```text
   $ claude mcp get github
   github:
     Scope: Local config (private to you in this project)
     Status: ✔ Connected
     Type: http
     URL: https://api.githubcopilot.com/mcp/
     Headers:
       Authorization: Bearer ${GITHUB_PAT}
       X-MCP-Toolsets: context,repos,pull_requests,issues
       X-MCP-Readonly: true
       X-MCP-Lockdown: true
   ```

   Without the variable it fails safely and names the cause:

   ```text
   $ env -u GITHUB_PAT claude mcp list
   github: https://api.githubcopilot.com/mcp/ (HTTP) - ✘ Failed to connect — HTTP 400: … Authorization header is badly formatted
    └ [Warning] [github] mcpServers.github: Missing environment variables: GITHUB_PAT
   ```

   In a session, `/mcp` lists `github` as connected.

4. **Use it:** run `/standup` (Part 1), or ask Claude about your own PRs and commits.

### What each header does

| Header                                               | Why                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Authorization: Bearer ${GITHUB_PAT}`                | The token comes from the environment at connect time. It isn't stored in `~/.claude.json` or in the repo                                                                                                                                                                                  |
| `X-MCP-Toolsets: context,repos,pull_requests,issues` | Only the toolsets a standup needs: `get_me` (context), commits (repos), PRs and issues                                                                                                                                                                                                    |
| `X-MCP-Readonly: true`                               | The server offers **only read tools**. Before I turned this on, the `pull_requests,issues` toolsets exposed 20 tools, including `merge_pull_request`, `create_pull_request`, `update_pull_request` and `issue_write`. With it on, the 4 toolsets expose 25 tools, and none of them writes |
| `X-MCP-Lockdown: true`                               | The repo is public. Lockdown hides issue and PR content written by people without push access, which narrows the prompt-injection surface. GitHub calls it a best-effort filter, not a security boundary, so it's one layer of several                                                    |

### Why local scope, and not the repo's `.mcp.json`

- **The token is personal.** A server that needs my credential belongs in my own config. Local
  scope lives in `~/.claude.json`, keyed to this project, and only I see it.
- **It leaves the team's setup alone.** The shared `.mcp.json` and `.claude/settings.json` are
  unchanged, so a teammate's sessions start exactly as before.
- **Permissions sit with the skill.** `/standup` pre-approves only its five read tools in its own
  `allowed-tools`. Any other GitHub tool still asks first. In run 1, `list_issues` was refused
  because it wasn't on that list.

If the team ever wants this server shared, the same command with `--scope project` writes it to
`.mcp.json`. That's a team decision, and I haven't made it.

## Demonstration: two real standups from GitHub data

**Task:** write my async standups for Project 3 from what I actually did, with no copy-pasting
from GitHub. Each run was a fresh headless session given only the slash command. Every GitHub fact
in the output came through the MCP server:

| Run                                                    | MCP calls                                                                                                                                                                                                                        | Output                                                                                                                            |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| [Run 2](./session-logs/run2-v2-sprint1.md): Nov 23–24  | **9**: `get_me` → `list_commits` (author `Lildonk`, `08:00Z`…`07:59:59Z`) → `search_pull_requests` ×2 (`author:` and `reviewed-by:`) → `search_issues` → `pull_request_read` ×4 (#6 details and commits, #5 reviews and details) | [`runs/run2-v2-output.md`](runs/run2-v2-output.md): the #5 review and merge, and #6 with its 17 commits, each linked              |
| [Run 3](./session-logs/run3-v2-today.md): Nov 25–Dec 7 | **11**: `get_me` → `list_commits` → `search_pull_requests` ×2 → `search_issues` (all empty for the period, which is correct), then searches without dates to confirm the queries work, and `is:open assignee:Lildonk` for Next   | [`runs/run3-v2-output.md`](runs/run3-v2-output.md): my local HW5 work, with "nothing on GitHub in this period" stated, not hidden |

The Sprint 1 standup the server produced:

```markdown
## Done

- Reviewed [#5](https://github.com/tianzach/referflow/pull/5) (status machine, #2):
  [approved](https://github.com/tianzach/referflow/pull/5#pullrequestreview-6035087784) and merged it.
- Opened [#6](https://github.com/tianzach/referflow/pull/6) (closes
  [#3](https://github.com/tianzach/referflow/issues/3)): referrer quota and duplicate-request guard,
  Plan mode + TDD ([51/51 quota tests](https://github.com/tianzach/referflow/commit/c4f6763…)),
  plus the HW4 partner session log, reflection and a log-render fix
  ([17 commits](https://github.com/tianzach/referflow/pull/6/commits)). #6 merged 2026-11-24.
```

### What MCP enabled that wasn't possible before

Most of these reads are _possible_ with the `gh` CLI. What the server changes is how **safely** and
**simply** a skill can do them:

| Need                        | Before (`gh` with my token)                                                                                                                     | With the GitHub MCP server                                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Can't change anything       | The same token that reads can also `gh pr merge` or `gh issue close`. Only a permission rule stands in the way                                  | `X-MCP-Readonly`: no write tool **exists** in the session. `/standup` has no `gh` at all, so its only route to GitHub can't write |
| Know who's running it       | Hard-code a login, or add `gh api user` to the team allowlist                                                                                   | `get_me`. Anyone can run the skill for themselves with no configuration                                                           |
| My commits in a time window | `git log` sees only what the local clone has fetched, and filters in local time                                                                 | `list_commits` with `author`, `since` and `until` on the server, and `fields` to return only the SHA, URL and message             |
| My reviews and their links  | `gh pr list --search "reviewed-by:…"`, then `gh pr view --json reviews` for each PR. Both work, but each needs its own flags and output parsing | `search_pull_requests` (`reviewed-by:`), then `pull_request_read` with `get_reviews` for the review URL                           |
| Text from outsiders         | Every comment and issue comes back, including any instructions planted in them                                                                  | `X-MCP-Lockdown` hides content from accounts without push access (best effort)                                                    |
| No change to team config    | Widen the shared `.claude/settings.json` allowlist for `gh api` / `gh search`                                                                   | Permissions live in the skill (`allowed-tools`), and the server in my local scope                                                 |

The result is a skill I can run several times a sprint, which produces linked evidence of my own
work and can't touch anyone else's.

## Limits and gotchas

- **Search needs qualifiers.** `search_issues` says it takes "natural language", but a plain query
  like "issues involving Lildonk" returned 0 results in run 1. `is:issue author:tianzach` returned
  9 when I tested it. The skill now always uses qualifier syntax.
- **Tools load on demand.** In headless runs the GitHub tools appear through `ToolSearch` after the
  server connects. Every run's first call loads them, so a prompt that forbids tools sees none.
- **Dates are UTC.** `list_commits` and search qualifiers take UTC timestamps. The skill converts
  my local day (PST, UTC−8) first. In v1 it didn't, and it reported that I had done nothing on
  Nov 23, although I started at 23:11 PST that day.
- **`updated:` is the last update.** A PR someone else touches after the period moves out of
  `updated:<range>`. The skill counts only what I did in the period, but a stricter v3 would search
  `created:` and `merged:` separately.
