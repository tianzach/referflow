---
name: standup
description: Write the current user's async standup for ReferFlow from their real activity. Reads only their own commits, pull requests, reviews and issues through the GitHub MCP server (read-only), plus their local uncommitted work, and writes Done / Next / Blockers with a link for every item to docs/standups/<login>/<date>.md. Use when the user runs /standup [since] [until].
argument-hint: "[since YYYY-MM-DD] [until YYYY-MM-DD]"
disable-model-invocation: true
allowed-tools: mcp__github__get_me mcp__github__list_commits mcp__github__search_pull_requests mcp__github__pull_request_read mcp__github__search_issues mcp__github__issue_read Bash(git remote get-url origin) Bash(git config user.name) Bash(git status *) Bash(git log *) Bash(git diff *) Bash(git branch *) Bash(date *) Bash(ls docs/standups/*)
---

# /standup (v1)

Arguments: `$ARGUMENTS`

Project 3 asks each partner for at least three async standups per sprint. This skill writes **one
standup for the person running it**, from what they actually did. It is a report of _their_ work,
so it never summarises or evaluates anyone else's.

## 0. Who and where

1. `mcp__github__get_me`: the user's GitHub `login` and name. If the GitHub MCP tools aren't
   available, stop and tell the user to `export GITHUB_PAT="$(gh auth token)"` and restart Claude
   Code (see `docs/hw5-zheqi-lv/mcp-github.md`).
2. `git remote get-url origin`: the `owner/repo`.
3. `git config user.name`: the name on the user's local commits.

## 1. Period

- With arguments: `since` is the first date, `until` the second (default: today).
- Without arguments: `since` is the date of the newest file in `docs/standups/<login>/`
  (`ls docs/standups/<login>/`). If there is none, use yesterday.

## 2. Gather the user's activity (read-only)

Use the GitHub MCP tools with `owner` and `repo` from step 0:

1. **Commits:** `list_commits` with `author: <login>`, `since`, `until`.
2. **Pull requests they opened:** `search_pull_requests` with
   `repo:<owner>/<repo> author:<login> updated:<since>..<until>`.
3. **Reviews they gave:** `search_pull_requests` with
   `repo:<owner>/<repo> reviewed-by:<login> updated:<since>..<until>`.
4. **Issues:** `search_issues` for issues in the repo that involve the user in the period.
5. **Local work:** `git status --short` and `git log --branches --not --remotes --oneline` for
   changes that aren't on GitHub yet.

## 3. Write the standup

```markdown
# Standup: <name> (@<login>), <today>

Period: <since> → <until>

## Done

- <what the user did> ([#6](…), [`abc1234`](…))

## Next

- <what the user plans to do next>

## Blockers

- <anything that stops them, or "None">
```

- **Done:** group commits under the PR or issue they belong to. One line per piece of work, with
  links.
- **Next:** the user's open PRs, issues assigned to them, and unfinished local work.
- **Blockers:** e.g. a PR of theirs waiting for review, or failing CI on it.

Save it to `docs/standups/<login>/<today>.md` and show it to the user.

## Constraints

- **Only the user's own work.** A teammate may appear only as the other side of the user's action
  ("reviewed #5"). Never summarise, rate or comment on a teammate's work.
- Every **Done** item has at least one link (commit, PR, review, issue) or names a local file.
- Don't invent work. If something isn't in the data, leave it out.
- Read-only: never write to GitHub, commit or push. No email addresses or tokens in the file.

## Done when

The file is saved and shown to the user.
