# `/tdd-issue` changelog

`SKILL.md` is the current version. Earlier versions are frozen in [`versions/`](./versions/), and
`git log -p -- .claude/skills/tdd-issue/` shows every edit.

Each version was tested by giving **a fresh headless session nothing but the slash command**
(`claude -p "/tdd-issue <n>" --permission-mode acceptEdits`). That session knows nothing about how
the skill was written, so it shows whether the instructions work on their own. Annotated logs:

| Run | Version | Issue                     | Result                                   | Log                                                                              |
| --- | ------- | ------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------- |
| 1   | v1      | #9 access policy (PR #12) | 7 ACs, 6 red → green cycles, 2 refactors | [session log](../../../docs/session-logs/2026-12-04-hw5-tdd-issue-v1-issue9.md)  |
| 2   | v2      | #10 AI output validation  | _see below_                              | [session log](../../../docs/session-logs/2026-12-04-hw5-tdd-issue-v2-issue10.md) |

## v2 (2026-12-04)

Every change comes from something run 1 did. The evidence is in the run's JSON result
(`permission_denials`) and on branch `feature/9-access-policy`.

| #   | What happened in run 1 (v1)                                                                                                                                                                                                                                                                                | Change in v2                                                                                                                                                                                                                         | Run 2 (v2) |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 1   | **7 permission denials, about 7% of the run's 103 turns.** 5 were compound commands (`cd … && git fetch && …`, `npx vitest … \| grep \| sort \| uniq -c`): one part that isn't allowlisted fails the whole command. v1 never said which commands to use                                                    | A **"Commands this skill runs"** table that matches `.claude/settings.json`, plus a rule: one command per Bash call, no `cd`/`&&`/pipes, read the full output                                                                        | _pending_  |
| 2   | `npm run test:coverage` was **denied twice even though `Bash(npm run test:*)` is allowlisted**: the rule is a word prefix, so it doesn't match `test:coverage`. The run worked around it with `npx vitest run --coverage`                                                                                  | The skill uses `npx vitest run --coverage`, which `Bash(npx vitest:*)` matches. The allowlist bug is reported to the repo owner. The skill doesn't edit permissions, and its constraints now forbid touching `.claude/settings.json` | _pending_  |
| 3   | "Start from an up-to-date main" had no command. `git fetch` was denied twice, and the run went on from the last fetched state without saying so clearly                                                                                                                                                    | Preconditions name the commands. Under `--auto`, skip the fetch and report which `origin/main` commit the branch was cut from                                                                                                        | _pending_  |
| 4   | **A spec gap was found while planning and then implemented anyway.** The plan noticed that AC4 lets feedback be written on a request CLOSED without ever being referred. v1 had no point at which to ask, so the rule shipped as written and only came up again in the final report                        | Ambiguities are tagged **`[decision]`** or `[detail]`. A new **step 4a checkpoint** stops before the first test to settle `[decision]` items with the user. Under `--auto` they're marked `UNRESOLVED` and copied into the PR        | _pending_  |
| 5   | **Name clash found late.** Issue #9 asked for `canSubmitRequest`, which already exists in `quota.ts` with a different meaning. The run shipped a second export with the same name and flagged it afterwards                                                                                                | Explore now has a **clash check** (search `src/lib` for every name the issue asks to export). Clashes are `[decision]` items, so the checkpoint catches them                                                                         | _pending_  |
| 6   | **Every red proved only that a function was missing.** All six reds failed with `Cannot find module './policy'` or `… is not a function`. That shows the functions didn't exist, not that the assertions catch wrong behaviour: an `expect(result).toBeDefined()` test would have been "red" just the same | Green adds a **mutation check**: break the new rule on purpose, see at least one assertion fail, undo it, then commit with `Mutation check: … → K failed` in the body. Red also says what does and doesn't count as a valid failure  | _pending_  |
| 7   | The run **stopped to ask for the "Human review applied" line** of the AI disclosure. That was the right instinct (it won't invent a human review), but it held up the PR                                                                                                                                   | The skill never fills in that line: it writes `_pending, filled in by the human reviewer_` and asks once, to push                                                                                                                    | _pending_  |
| 8   | `$ARGUMENTS` was pasted straight into branch names and commit messages. That works for `9`, but breaks as soon as there's a flag                                                                                                                                                                           | `<n>` is defined as the first word of the arguments. `--auto` is parsed separately; `argument-hint` is `<issue-number> [--auto]`                                                                                                     | _pending_  |

Kept from v1 because run 1 got it right: the explore-first order (it found and shared `partyOf`
instead of duplicating it), red/green counts in commit bodies, refactors only after a green that
leaves duplication, and updating `docs/architecture.md` when a layer dependency changes. v2 now
says so explicitly.

## v1 (2026-12-04)

First version ([`versions/v1.md`](./versions/v1.md)). It packages the HW4 workflow from #2 and #3:
read the ACs → branch → explore → plan → one red → green (→ refactor) cycle per AC → gates →
outcome note → PR with AI disclosure. Run 1 used this version.
