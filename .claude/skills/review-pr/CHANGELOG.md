# `/review-pr` changelog

`SKILL.md` is the current version (v2). Earlier versions are frozen in [`versions/`](./versions/),
and `git log -p -- .claude/skills/review-pr/` shows every edit.

## How each version is run

Each version runs in **a fresh headless session that is given only the slash command**, in a
checkout of the repo that is not the writer's session:

```bash
claude -p "/review-pr <n>" --permission-mode acceptEdits \
  && gh pr review <n> --comment --body-file .review-pr/<n>/review.md
```

## Usage log

| Run | Date       | Skill | PR                                                   | Writer                     | Result                                                                                                                                                                                                                     |
| --- | ---------- | ----- | ---------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 2026-12-07 | v1    | [#21](https://github.com/tianzach/referflow/pull/21) | Claude Code (#19 worktree) | Request changes. 1 blocker (the Stop hook misses unstaged edits to tracked files), 3 majors, 11 minors. **Self-post denied** by the project `ask` rule, so the review was posted from the shell. $3.64, 5 turns            |
| 2   | 2026-12-07 | v1    | [#22](https://github.com/tianzach/referflow/pull/22) | Claude Code (#20 worktree) | Request changes. 2 majors (production migrations can be skipped silently; prod secrets readable from any branch), 13 minors and nits. **Self-post denied** the same way, and `git ls-tree` was denied too. $3.42, 10 turns |

Both runs found real defects that the writer's own tests and its live check had missed. See the
fix commits on #21 and #22.

## v2 (2026-12-07): never post, read-only sub-agents

What run 1 and run 2 showed, and what changed:

| Problem seen in the runs                                                                                                                                                                                     | v2 change                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--post` never worked headless: the project `ask` rule on `gh pr review` wins over `--allowedTools` and is denied in `-p` mode. Both reviews were lost until they were dug out of the permission-denial log. | The skill never posts. It writes `.review-pr/<n>/review.md` and the caller posts it (`&& gh pr review … --body-file`). `--post` is gone.                                                                  |
| Run 1 found that pre-approving `Bash(gh pr review:*)` (the v1 advice) also pre-approves `--approve`, while the reviewer reads untrusted PR text: an injection risk.                                          | No `--allowedTools` advice. A new `PreToolUse` hook, `guard-bash.mjs`, blocks `gh pr review --approve/-a/--request-changes/-r` in every session (tested).                                                 |
| Both sub-agents had `Bash`, and the allow list lets `git commit` and `npm run format` run unprompted, so "read-only" was only a promise in the prompt (run 1, major).                                        | The sub-agents get only `Read, Grep, Glob`. The orchestrator packs `.review-pr/<n>/context.md` (PR, ACs word for word, commits, CI) and `diff.patch` (`git diff --function-context --output=…`) for them. |
| The AI-disclosure check flagged the `pending…` line that `/tdd-issue` tells writers to use (run 1).                                                                                                          | `pending` is reported as "pending (partner review not done yet)", not as missing.                                                                                                                         |
| "Ask before `git fetch`" can't be answered headless (run 1). Run 2's `git ls-tree` was denied.                                                                                                               | `git fetch` is on the allow list, and the command table lists only allowed commands. Files at head are read with `git show origin/<head>:<path>`.                                                         |

## v1 (2026-12-07, issue #19)

First version, frozen in [`versions/v1.md`](./versions/v1.md). It was the reviewer half of the
writer/reviewer pattern: refuse to run in the writer's session, send both sub-agents in parallel
with only the PR and issue numbers, verify each finding against the diff, and post one comment
(never `--approve`).
