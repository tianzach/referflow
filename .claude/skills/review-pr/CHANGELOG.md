# `/review-pr` changelog

`SKILL.md` is the current version. Earlier versions are frozen in `versions/` when they are
replaced, and `git log -p -- .claude/skills/review-pr/` shows every edit.

## v1 (2026-12-07, issue #19)

First version. It is the reviewer half of the writer/reviewer pattern: it runs in a fresh session,
sends the `clear-reviewer` and `security-reviewer` sub-agents in parallel, verifies their findings
against the diff and writes a single C.L.E.A.R. review.

Design choices:

- **Fresh session only.** If the session already edited the PR, the skill refuses and prints the
  `claude -p` command to run instead. A reviewer that shares the writer's context tends to
  confirm the writer's assumptions.
- **Numbers, not opinions, to the sub-agents.** They read the diff themselves, so the review is
  not anchored on a summary.
- **Verify before posting.** Every finding must point at a `file:line` that the orchestrating
  session opened and confirmed. Sub-agent findings are input, not output.
- **Comment, never approve.** The human partner owns the merge decision, and GitHub doesn't let
  the PR author approve their own PR anyway.

## Usage log

| Date | PR  | Writer | Run by | Result | Notes |
| ---- | --- | ------ | ------ | ------ | ----- |
