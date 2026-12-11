---
name: standup
description: Write the current user's async standup for ReferFlow from their real activity. Reads only their own commits, pull requests, reviews and issues through the read-only GitHub MCP server, plus their local uncommitted work, and writes a short Done / Next / Blockers note with a link for every item to docs/standups/<login>/<until>.md. Day boundaries follow the user's local timezone. Use when the user runs /standup [since] [until].
argument-hint: "[since YYYY-MM-DD] [until YYYY-MM-DD]"
disable-model-invocation: true
allowed-tools: mcp__github__get_me mcp__github__list_commits mcp__github__search_pull_requests mcp__github__pull_request_read mcp__github__search_issues Bash(git remote get-url origin) Bash(git config user.name) Bash(git status --short) Bash(git diff --stat) Bash(git log *) Bash(date *) Bash(ls docs/standups/*) Bash(npx prettier --write docs/standups/*)
---

# /standup (v2)

Arguments: `$ARGUMENTS`

Project 3 asks each partner for at least three async standups per sprint. This skill writes **one
short standup for the person running it**, from what they actually did. It reports _their_ work
only, so it never summarises or evaluates anyone else's.

**One command per Bash call.** Run every command exactly as written below: no `cd`, `&&`, pipes or
`2>/dev/null`. The allowlist in this file's `allowed-tools` matches single commands, and a chained
command is denied as a whole (v1 lost a turn that way). The only MCP tools are the five named in
`allowed-tools`. `list_issues` is not one of them.

## 0. Who, where, which timezone

1. `mcp__github__get_me` → `login` and `name`. If no `mcp__github__*` tool exists, stop and tell
   the user to `export GITHUB_PAT="$(gh auth token)"` and restart Claude Code
   (`docs/hw5-zheqi-lv/mcp-github.md`).
2. `git remote get-url origin` → `owner/repo`.
3. `git config user.name` → the name on local commits.
4. `date "+%Y-%m-%d %Z %z"` → today and the user's timezone offset.

## 1. Period, in the user's local time

- **Two dates:** `since` and `until`. **One date:** `since`, and `until` is today. **None:** list
  `ls docs/standups/<login>`. `since` is the day after the newest file's date. If there is no file,
  `since` is today.
- Dates are **local days**. Convert them to UTC for GitHub: `since` 00:00:00 and `until` 23:59:59
  local time, minus the offset. For example, at `-0800`, 2026-11-23 → 2026-11-24 is
  `2026-11-23T08:00:00Z` → `2026-11-25T07:59:59Z`. If the period crosses a daylight-saving change,
  get each date's offset with `date -j -f %Y-%m-%d <date> +%z` (macOS) or `date -d <date> +%z`
  (Linux).
- **Catch-up:** if `until` is before today, the standup describes a past period. Say so in the
  header. Steps 3 and 4 then describe the state **at the end of the period**, not today.

## 2. Gather the user's activity (read-only)

Use `owner`/`repo` from step 0 and the UTC bounds from step 1 (`<S>..<U>` below). GitHub search
needs **qualifier syntax**. Plain words like "issues involving me" return nothing (v1 got 0 results
that way). Ask only for the fields you need (`fields: [number, title, state, html_url, created_at,
closed_at]`).

1. **Commits:** `list_commits` with `author: <login>`, `since: <S>`, `until: <U>`.
2. **PRs they opened or updated:** `search_pull_requests`,
   `repo:<owner>/<repo> is:pr author:<login> updated:<S>..<U>`.
3. **PRs they reviewed:** `search_pull_requests`,
   `repo:<owner>/<repo> is:pr reviewed-by:<login> updated:<S>..<U>`. For each one,
   `pull_request_read` with `get_reviews`. Keep only **the user's** reviews submitted in the period,
   and use them for the state and the link only. Never quote a review body.
4. **Issues their PRs closed:** `pull_request_read` (`get`) on each PR from 2, and read `Closes #N`
   in the body.
5. **Issues they opened:** `search_issues`,
   `repo:<owner>/<repo> is:issue author:<login> created:<S>..<U>`.
6. **Local work, only if the period includes today:** `git status --short`, `git diff --stat` and
   `git log --branches --not --remotes --oneline` (commits that aren't pushed yet).

Count only what **the user did in the period**: a PR they opened, a review they submitted, commits
they made, or one of their PRs merged. If someone else only updated a PR in the period, that isn't
the user's work. Leave it out.

## 3. Next and Blockers

- **Suggestions from the data:** the user's PRs still open at `until`, open issues assigned to
  them (`search_issues`, `repo:<owner>/<repo> is:issue is:open assignee:<login>`, for today only),
  and their unfinished local work (for today only).
- **Next is the user's plan, not yours.** Ask once with `AskUserQuestion`: offer the suggestions as
  options (multi-select) and let them add their own. If you can't ask or there is no answer, write
  each suggestion as `- (suggested) …` and add `- _(add your plan)_`. In v1 the run invented a plan,
  and for a catch-up it listed today's state.
- **Blockers** come from the data only: one of the user's PRs waiting for review at `until`, or
  failing checks on it. Describe the state ("#6 is waiting for review"), never a person. If there
  are none, write `None`.

## 4. Write it

```markdown
# Standup: <name> (@<login>), <until>

_Period <since> → <until> (<tz>). Written <today><, catch-up>._

## Done

- <one line per piece of work, with links>

## Next

- …

## Blockers

- None
```

- **Short:** at most 8 bullets under Done, **no sub-bullets**, and at most two lines each. One
  bullet per PR, review, issue or local change. Fold a PR's commits into it as
  "([N commits](https://github.com/<owner>/<repo>/pull/<n>/commits))". List a commit that belongs
  to no PR by its short SHA. v1 had 14 commit links in nested bullets.
- Every Done bullet has a link or names a local path. Quote a number (tests, coverage) only from
  the user's own commit or PR text, and link it.
- Save it as `docs/standups/<login>/<until>.md`. The file is named after the end of the period, so
  step 1 can find where the next standup starts. If the file already exists, ask before
  overwriting it. If you can't ask, stop and say so.
- Run `npx prettier --write docs/standups/<login>/<until>.md`, because CI checks formatting.

## Constraints

- **Only the user's own work.** A teammate may appear only as the other side of the user's action
  ("reviewed #5", "#6 merged"). Never summarise, rate or comment on a teammate's work. Don't quote PR
  descriptions or review bodies.
- Don't invent work or plans. If something isn't in the data, leave it out or ask.
- Read-only: never write to GitHub, commit or push. The MCP server is read-only as well. No email
  addresses or tokens in the file.

## Done when

The file is saved and formatted. Reply with the standup, its path and anything you couldn't
determine.
