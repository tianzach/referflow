# Project 3 Reflection: Zichen Tian

_ReferFlow. My areas: Claude Code tooling (#19, PR #21), the CI/CD pipeline and security gates
(#20, PR #22), auth (#26, PR #27), the candidate pages (#28, PR #29), the deploy, mutation testing
(#30, PR #31) and the Agent SDK assistant (#50, PR #51)._

## From asking Claude to making it unable

HW5 ended with a wish list: hooks that enforce our rules, and a reviewer sub-agent. In P3 I built
both, and learned the gap between a rule written in a prompt and a rule the harness enforces.
`CLAUDE.md` used to _ask_ Claude to format its edits and run the tests. Now a `PostToolUse` hook
formats and lints every edit, a `Stop` hook won't let a turn end while the typecheck or the tests
fail, and a `PreToolUse` hook refuses writes to `.env`, applied migrations, the lockfile and
generated code.

A hook needs tests like any other code. The first `/review-pr` run found that my `Stop` hook missed
unstaged edits to tracked files. Later Zheqi found that the Bash guard misses combined short flags
(`gh pr review -ab`). I now treat a hook as one layer, not the boundary.

## A reviewer that doesn't share the writer's context

`/review-pr` runs in a fresh headless session. Its sub-agents can only read, so they can't fix what
they find, and they aren't anchored on my reasoning. On #22 it found that production migrations
could be skipped without any error. On #27 it found that parallel sign-in guesses all read "fewer
than five failures" before any of them recorded one, so the rate limit didn't hold. CI was green
both times.

## Green tests are not evidence

Coverage on `src/lib` was already 100% when I added Stryker, and 11 mutants still survived. One was
a real bug: company names didn't match across `ß` and `SS`, so the duplicate-request guard could
miss a repeat request. Request submission first used a SERIALIZABLE transaction, the textbook
answer. Under parallel E2E load it failed unrelated candidates, so a per-(candidate, referrer)
advisory lock replaced it. The Agent SDK assistant passed every mocked test, then failed its first
real run: the Claude CLI rejects the `$schema` key that Zod adds to a JSON Schema. Plausible code is
cheap now. Evidence that it works is the expensive part, and most of my time went there.

## What I'd do differently as a partner

Our pair process was the weakest part. In Sprint 1 the non-merge commits split 82 to 17. In Sprint
2 I opened six PRs in two days, and none merged until the evening before the sprint ended, because
`main` needs a partner's approval. The rule made the dependency visible, as intended. But I should
have agreed on a review window on day one. I should also have sent small PRs one at a time, not a
stack that also conflicted on the lockfile. Once Zheqi reviewed, the reviews were thorough and
caught what my automated reviewer missed: the Bash-guard bypass, a prompt-injection path into the
CI review, and Vercel building on Node 26 while CI tested on 24.

## How my role changed

Claude wrote almost all of the code in my PRs. My own work became writing acceptance criteria
precise enough to test, choosing which claims to verify, and rejecting first answers that only
looked right, including Claude's.
