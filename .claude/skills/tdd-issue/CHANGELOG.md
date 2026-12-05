# `/tdd-issue` changelog

`SKILL.md` is the current version (v2). Earlier versions are frozen in [`versions/`](./versions/),
and `git log -p -- .claude/skills/tdd-issue/` shows every edit.

## How each version was tested

Each version was run on a real issue by **a fresh headless session that was given only the slash
command**:

```bash
claude -p "/tdd-issue <n>" --permission-mode acceptEdits --output-format json
```

That session knows nothing about how the skill was written, so it shows whether the instructions
work on their own. Its permissions are exactly the project allowlist. The JSON result lists every
permission denial, and the transcript is rendered into an annotated session log.

| Run | Skill | Issue                                       | Session log                                                                    |
| --- | ----- | ------------------------------------------- | ------------------------------------------------------------------------------ |
| 1   | v1    | #9 access policy functions → PR #12         | [run 1 log](../../../docs/session-logs/2026-12-04-hw5-tdd-issue-v1-issue9.md)  |
| 2   | v2    | #10 AI assistant output validation → PR #13 | [run 2 log](../../../docs/session-logs/2026-12-04-hw5-tdd-issue-v2-issue10.md) |

### v1 vs v2 at a glance

| Measure                                     | Run 1 (v1)                      | Run 2 (v2)                                                |
| ------------------------------------------- | ------------------------------- | --------------------------------------------------------- |
| Permission denials                          | 7                               | 2 before the checkpoint, **0** after                      |
| Behaviour questions settled before any test | 0 (2 found, then shipped as is) | **4** (asked at the checkpoint, answered by human)        |
| Reds that only proved "function is missing" | 6 of 6                          | 1 of 6 (AC1, a new module); the rest assertions or errors |
| Mutation checks                             | none                            | 12, **1 found an untested rule** → extra test             |
| Open questions left in the PR               | 2                               | 0                                                         |
| PR held up asking for the human-review line | yes                             | no (`_pending_` placeholder)                              |
| Tests added / coverage                      | 71 / 100%                       | 100 / 100%                                                |
| Tool calls · wall time · API list cost      | 102 · 7.5 min · ≈ $2.60         | 207 · 13.7 min · ≈ $8.20                                  |

v2 costs about three times as much per issue. Most of the extra goes on the mutation checks (two
extra test runs per break) and on reading the library before planning. That's the price of reds and
greens that mean something, but it's also the main thing to work on in v3.

## v2 (2026-12-04)

Every change comes from something run 1 actually did. The evidence is the run's
`permission_denials`, its transcript and branch `feature/9-access-policy`.

### 1. Allowlisted commands, one per call

- **Run 1:** 7 permission denials, 5 of them compound commands (`cd … && git fetch && …`,
  `npx vitest … | grep | sort | uniq -c`). If one part isn't allowlisted, the whole command is
  denied. v1 never said which commands to use.
- **v2:** a "Commands this skill runs" table that matches `.claude/settings.json`, plus a rule: run
  each command on its own, with no `cd`/`&&`/pipes, and read the full output.
- **Run 2:** 0 denials after the checkpoint. The two before it were `git fetch` (expected, see 3)
  and a `node -e` library probe that wasn't in the table.

### 2. Coverage that runs unattended

- **Run 1:** `npm run test:coverage` was denied twice, although `Bash(npm run test:*)` is
  allowlisted. That rule is a word prefix, so it matches `npm run test -- …` but not
  `test:coverage`. The run worked around it with `npx vitest run --coverage`.
- **v2:** the skill uses `npx vitest run --coverage`, which `Bash(npx vitest:*)` matches. The skill
  must not change permissions itself: its constraints forbid editing `.claude/settings.json`. The
  allowlist bug was reported, and the repo owner approved the fix (`ba7166a`).
- **Run 2:** gate 5 ran first time with no prompt (log step #194).

### 3. Preconditions name their commands

- **Run 1:** "Start from an up-to-date main" had no command. `git fetch` was denied twice, and the
  run went on from the last fetched state without saying so clearly.
- **v2:** the preconditions name each command. If the fetch can't run, say which `origin/main`
  commit the branch was cut from.
- **Run 2:** `git fetch` was still denied (it isn't allowlisted), and this time the final report
  states the base commit (`20c34f2`) and asks for it to be checked before merging.

### 4. A checkpoint before the first test

- **Run 1:** the plan noticed that AC4 lets feedback be written on a request CLOSED without ever
  being referred, a gap in the issue. v1 had no point at which to ask, so the rule shipped as
  written and came up again only in the final report. It's still an open question on PR #12.
- **v2:** ambiguities are tagged `[decision]` (changes behaviour or API) or `[detail]`. **Step 4a**
  stops after the plan commit until every `[decision]` is settled by the user. Under `--auto`
  they're marked `UNRESOLVED` and copied into the PR.
- **Run 2:** it stopped with four `[decision]` items (fence strictness, the order of stripping and
  length checks, the error path for non-object JSON, which control characters to remove). Each
  came with options and a recommendation. The human chose, the session resumed, the decisions were
  recorded in the plan, and the PR has no open questions.

### 5. Clash check for exported names

- **Run 1:** issue #9 asked for `canSubmitRequest`, which already exists in `quota.ts` with a
  different meaning. The run noticed it while exploring but shipped a second export with the same
  name and only flagged it afterwards.
- **v2:** Explore searches `src/lib` for every name the issue asks to export. Clashes become
  `[decision]` items, so the checkpoint catches them.
- **Run 2:** it reported "no existing names" after listing and reading every module in `src/lib`.
  It didn't run the suggested Grep. That's fine with four modules, but it wouldn't scale (see v3
  candidates).

### 6. A mutation check before every green commit

- **Run 1:** all six reds failed with `Cannot find module './policy'` or `… is not a function`.
  That proves the code was missing, not that the assertions catch wrong behaviour:
  `expect(result).toBeDefined()` would have been "red" just the same.
- **v2:** after green, break the new rule on purpose, confirm at least one assertion fails, undo
  the break, check `git diff`, then commit with `Mutation check: … → K failed` in the body. If
  nothing fails, add the missing test as a new red step. Red also spells out what counts as a
  valid failure.
- **Run 2:** 12 mutation checks. One survived: with the closing-fence `endsWith` check removed, all
  34 tests still passed, so an unclosed fence would have been accepted. The run added a guard test,
  showed that it fails against the mutation, and committed it separately as
  `c18952a test(assistant): pin the closing-fence check found by the mutation check`.

### 7. Never write the human-review line

- **Run 1:** the run stopped to ask the human for the "Human review applied" line of the AI
  disclosure. Not inventing a human review was the right instinct, but it held up the PR.
- **v2:** the skill writes `_pending, filled in by the human reviewer_` and asks only one thing:
  whether to push.
- **Run 2:** the PR body had the placeholder, and the only question was "Push and open the PR?".

### 8. Argument parsing

- **Run 1:** `$ARGUMENTS` was pasted straight into branch names and commit messages. That's fine
  for `9`, but breaks as soon as a flag is added.
- **v2:** `<n>` is the first word of the arguments, `--auto` is read separately, and
  `argument-hint` is `<issue-number> [--auto]`.
- **Run 2:** branch `feature/10-validate-assistant-output` and every commit reference `#10`
  correctly.

### Kept from v1

Run 1 got these right, and v2 now says them explicitly: explore before planning (it found and
shared `partyOf` instead of duplicating it), red and green counts in commit bodies, refactoring only
after a green that left duplication, and updating `docs/architecture.md` when a layer dependency
changes.

## v3 candidates (not done yet)

- **Make the clash check a command**, not advice: one Grep per name, with its output quoted in the
  plan. Run 2 skipped the Grep.
- **Bring the cost down:** run mutation checks with `-t "ACn"` to run only that AC's tests, and cap
  them at two per AC.
- **Exercise `--auto`.** Both runs were interactive in the checkpoint sense, so the unattended path
  is still untested.
- **Enforce, don't just instruct:** a `PreToolUse` hook on `git commit` that rejects a
  `test(…): red` commit with staged non-test files. Today that rule is only text in the skill.

## v1 (2026-12-04)

First version ([`versions/v1.md`](./versions/v1.md)). It packages the HW4 workflow from #2 and #3:
read the ACs → branch → explore → plan → one red → green (→ refactor) cycle per AC → gates →
outcome note → PR with AI disclosure. Run 1 used this version.
