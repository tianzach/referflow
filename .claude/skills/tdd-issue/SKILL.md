---
name: tdd-issue
description: Implement one ReferFlow GitHub issue end to end with strict TDD. Reads the issue's acceptance criteria, creates the feature branch, writes a plan and stops for a decision on any ambiguity, then makes a red → green → refactor commit cycle per acceptance criterion, checks each green with a quick mutation test, runs the quality gates and opens a PR with the AI-disclosure block. Use when the user runs /tdd-issue <issue#> [--auto] for domain or policy logic under src/lib/.
argument-hint: <issue-number> [--auto]
disable-model-invocation: true
---

# /tdd-issue (v2)

Arguments: `$ARGUMENTS`

Take one GitHub issue from acceptance criteria to an open pull request, following the TDD and git
rules in `CLAUDE.md`. The git history this produces is graded evidence, so commit order and commit
messages matter as much as the code.

- **`<n>`** is the first word of the arguments, the issue number. Use `<n>` everywhere below. Never
  paste the raw argument string into a branch name or commit message.
- **`--auto`** means nobody is watching (a headless `claude -p` run, CI). Every stop-and-ask point
  below says what to do instead under `--auto`.

## Commands this skill runs

Each command must match `.claude/settings.json` so the run doesn't stall on permission prompts.
Run each one **as its own Bash call, exactly as written**: no `cd`, no `&&` chains, no pipes into
`grep`/`tail`/`sort`. A compound command is only allowed if every part of it is. The v1 run had 7
commands denied, and 5 of them were compound commands or pipes. Read the full output instead of
filtering it.

| Purpose               | Command                                                                  |
| --------------------- | ------------------------------------------------------------------------ |
| Issue                 | `gh issue view <n>`                                                      |
| Tree state            | `git status -sb`, `git log --oneline -5 origin/main`                     |
| Branch                | `git switch main`, `git checkout -b feature/<n>-<slug>`                  |
| One test file         | `npx vitest run <path/to/file.test.ts>`                                  |
| Suite / gates         | `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`  |
| Coverage              | `npx vitest run --coverage`, not `npm run test:coverage` (see CHANGELOG) |
| Formatting            | `npx prettier --write <files>`                                           |
| Commit                | `git add <paths>`, `git commit -F -` with a heredoc body                 |
| Push / PR (ask first) | `git push -u origin <branch>`, `gh pr create --base main --body-file …`  |

`git fetch origin` is not allowlisted, so it prompts. That's fine interactively. Under `--auto`
skip it and say in the final report which `origin/main` commit the branch was cut from.

## 0. Preconditions

- If `<n>` is missing, run `gh issue list --label tdd --state open` and ask which issue to work on.
- `git status -sb` must show a clean tree. If it doesn't, stop and ask; never stash or discard
  someone else's changes.
- Run `git fetch origin` (interactive only), `git switch main`, and check that local `main` matches
  `origin/main`. If it doesn't, ask before going on.

## 1. Read the issue

Run `gh issue view <n>` and extract every acceptance criterion as `ACn: <text>`, the Definition of
Done, and the module path the issue names. If there are no acceptance criteria, stop and ask the
user to add them. Don't invent any.

## 2. Branch

`git checkout -b feature/<n>-<slug>`, where `<slug>` is 2–4 kebab-case words from the issue title.

## 3. Explore

Before planning, read:

- the existing modules and tests in the target `src/lib/<domain>/` folder (copy their conventions:
  fixtures at the top, one `describe` per AC, discriminated-union results, `it.each` tables)
- `prisma/schema.prisma` for the models and enums involved
- anything the Definition of Done says to reuse. Search for an existing helper before writing a new
  one.

**Clash check.** For every name the issue asks you to export, search `src/lib` for an existing
export with the same name (Grep for `export function <name>`, `export const <name>` and
`export type <name>`). Every clash goes on the ambiguity list in step 4. In the v1 run, issue #9's
`canSubmitRequest` already existed in `quota.ts` with a different meaning, and the run only
reported this after it had shipped the duplicate.

## 4. Plan

Write `docs/plans/<NNN>-<slug>.md` (`NNN` = `<n>` zero-padded to 3 digits) with:

- **Explore findings**: what exists and what you'll reuse
- **Approach**: function signatures and result types
- **Ambiguities**: number each one and tag it either
  - `[decision]`: the answer changes observable behaviour or the public API (which statuses
    allow an action, error precedence, a name clash), or
  - `[detail]`: an internal choice a reviewer won't care about (helper names, fixture layout)
- **Commit plan**: the ordered red / green / refactor commits, one cycle per AC. Group two ACs only
  when a separate red commit for the second one couldn't fail. Say so in the plan.

Commit as `docs(plan): <topic> plan for #<n>`.

## 4a. Checkpoint: settle `[decision]` items before any test is written

If there are no `[decision]` items, go on. Otherwise:

- **Interactive:** stop. For each `[decision]`, list the options and your recommendation, and ask
  the user to choose (with the AskUserQuestion tool when it is available). Record each answer in
  the plan under the item (`Decided: … (by <user>, <date>)`), amend the plan commit, and continue.
  If an answer contradicts the issue text, suggest updating the issue too.
- **`--auto`:** don't stop. Follow the issue text literally, mark each item `UNRESOLVED` in the
  plan, and copy them into the PR under "Open questions". Never guess beyond what the issue says.

In v1 the gap in issue #9's AC4 (feedback allowed on a request that was CLOSED without being
referred) was found during planning, but there was no point at which to ask. It was implemented as
written and only came up again in the final report.

## 5. Red → green → refactor, one AC at a time

For each cycle in the commit plan:

1. **Red.** Add tests for this AC only, in a `describe("ACn: <criterion>", …)` block in the unit
   test file next to the module. Run `npx vitest run <test file>`. The red must fail for the
   reason you expect: an assertion (`expected … received …`), or `… is not a function` / a missing
   module for code that doesn't exist yet. A syntax error, a wrong import path or a crashing fixture
   doesn't count as red. Fix it first. Run `npx prettier --write` on the test file, then commit
   **only the test file**:

   ```
   test(<scope>): red — <behaviour> (#<n>)

   ACn: <one line on what the tests pin down>
   Red: <N failed (reason)>, <M passed>
   ```

2. **Green.** Write the minimum code that makes the tests pass. Run the test file, then `npm test`.
3. **Mutation check, before committing green.** A red that only says "is not a function" proves
   the function was missing, not that the assertions catch wrong behaviour. Every red in the v1 run
   was of that kind. So break the rule you just wrote on purpose (flip a comparison, return the
   opposite result, delete one branch) and run the test file. **At least one test for this AC must
   fail with an assertion.** Then undo the change, run the file again to see green, and check with
   `git diff` that only the intended code is left. If nothing failed, the tests are too weak. Add
   the missing case as a new red step before going on. Commit:

   ```
   feat(<scope>): green — <behaviour> (#<n>)

   <what the code does, one or two lines>
   Green: <file> N/N, suite M/M. Mutation check: <what you broke> → <K> failed.
   ```

4. **Refactor** when there's duplication or an unclear name, with tests green before and after:
   `refactor(<scope>): <what> (#<n>)` with `No behaviour change: …` in the body. Skip it if
   there's nothing worth changing.

`<scope>` is the domain folder name (`auth`, `referrals`, `assistant`, …). If a change alters a
dependency between layers, update the layer table in `docs/architecture.md` in its own
`docs(architecture)` commit.

## 6. Quality gates

Run each as a separate call, in this order, and fix whatever fails:

1. `npm run lint`
2. `npm run typecheck`
3. `npm run format:check`
4. `npm test`
5. `npx vitest run --coverage`: check the percentage the Definition of Done asks for. The global
   70% gate is only a floor.

## 7. Record the outcome

Append an **Outcome** section to the plan: a table of every commit with its red or green result,
what differed from the plan and why, the mutation checks, any `UNRESOLVED` items, and the final
test count and coverage. Commit as `docs(plan): record implementation outcome for #<n>`.

## 8. Pull request

- **Interactive:** ask once, "Push `<branch>` and open the PR?". Under `--auto`, stop here and put
  the exact push and `gh pr create` commands in the report.
- Write the body to a temporary file that follows `.github/pull_request_template.md`:
  `Closes #<n>`, the ACs as a checked list, the gate results, the red/green commit list
  (`git log --oneline main..HEAD`), an **Open questions** section for unresolved `[decision]`
  items, and the AI-disclosure block.
- AI disclosure: fill in the percentage, tool and model. **Never fill in "Human review applied"
  yourself.** Write `_pending, filled in by the human reviewer_`. In v1 the run stopped and asked
  for this line, which held up the PR. Leave the C.L.E.A.R. section empty for the reviewer.

## Constraints

- Never put implementation code in a red commit, or tests for a later AC in a green commit.
- Never weaken, skip or delete a failing test to get to green. Fix the code, or stop and ask.
- A mutation-check edit is never committed. `git diff` must be clean of it before the green
  commit.
- Domain and policy code under `src/lib/` stays pure: no Prisma Client, Next.js or Auth.js
  imports. Type-only imports from `@/generated/prisma/models` are fine. Enum values come from
  `@/generated/prisma/enums`; don't redeclare string literals.
- Expected failures return `{ ok: true, … } | { ok: false, error }`. Throw only for programmer
  errors.
- Don't edit `src/generated/**`, `package-lock.json`, `.claude/settings.json` or applied
  migrations.
- Never push to `main`, force-push or merge the PR.

## Done when

The PR is open (or, under `--auto`, the branch is ready to push) and all of the following are
true: every AC has a red commit and then a green commit with a mutation check, the gates in step 6
pass, and the plan has an Outcome section. Reply with:

1. the PR URL, or the push and PR commands
2. the commit list with red and green results
3. the `[decision]` items: what was decided, or which are still `UNRESOLVED`
4. anything the reviewer should look at closely
