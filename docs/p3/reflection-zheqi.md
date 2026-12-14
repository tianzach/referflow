# Project 3 Reflection: Zheqi Lv

_ReferFlow. My areas: the referrer side, which is the profile, review queue, pipeline actions, and
private notes and feedback (#33–#36, PRs #39, #40, #41, #43), with their integration tests (#37);
partner reviews of Zichen's PRs (#21, #22, #25, #27, #29, #31, #49); and the quota guard from HW4
(#3, PR #6)._

## Starting late, and what the record showed

The repository made my absence measurable. After Sprint 1 the non-merge commits split 82 to 17, I
had posted no standups, and in Sprint 2 six of Zichen's PRs waited on my review because `main`
needs a partner's approval. That rule did what it was meant to do: it put the dependency in front
of me. I took the whole referrer area, about 40 commits, so the history would reflect a pair.

## Delegating, and what I kept

Claude Code wrote almost all of the code in my PRs. I worked by setting standing rules for the
session: follow Zichen's sprint plan, don't change his work without a reason, double-check
everything, and post nothing to GitHub I hadn't approved. The last one was enforced, not just
asked for. Claude Code's permission check refused a push until I approved it explicitly. My part
became writing acceptance criteria precise enough to test, and deciding which results to trust.

## A test isn't evidence until you've seen it fail

"Double-check everything" kept finding things. The test "with one slot left, 10 approvals at once
approve exactly one" passed with the advisory lock removed. Prisma's pg adapter opens connections
on demand, so the first approval committed before the other nine had connected, and the race never
happened. Opening ten connections first made it real: without the lock, all ten approvals went
through. The private note test only counted once I had made it fail by adding `privateNotes` to
the candidate's query.

Reviewing Zichen's PRs the same way found a Bash-guard bypass with combined short flags, the CI AI
reviewer running in auto mode (a prompt-injection path), Vercel building on Node 26 while CI tested
on 24, and one "equivalent" Stryker mutant that the tests actually killed. His reviews of my stack
returned the favour: four places where nothing would notice a break, such as no test ever unticking
"Accepting requests". Every one of those fixes was a test that could fail.

## What I'd do differently

Post a standup from day one, and review within the 24 hours we agreed on. Send PRs one at a time:
a stack of four meant every review fix had to be merged up through the branches above it. Watch
the machine as well as the code. Five worktrees with their own `node_modules` filled the disk
mid-review and crashed the local Postgres.

## How my role changed

The work that mattered most wasn't typing code. It was choosing the rules, reading what came back,
and refusing to count a green check as proof until it had been red.
