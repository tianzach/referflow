---
name: tdd-issue
description: Implement one ReferFlow GitHub issue end to end with strict TDD. Reads the issue's acceptance criteria, creates the feature branch, writes a plan, makes a red → green → refactor commit cycle per acceptance criterion, runs the quality gates and opens a PR with the AI-disclosure block. Use when the user runs /tdd-issue <issue#> for domain or policy logic under src/lib/.
argument-hint: <issue-number>
disable-model-invocation: true
---

# /tdd-issue $ARGUMENTS

Take GitHub issue **#$ARGUMENTS** from acceptance criteria to an open pull request, following the
TDD and git rules in `CLAUDE.md`. The git history this produces is graded evidence, so commit
order and commit messages matter as much as the code.

## 0. Preconditions

- `$ARGUMENTS` must be an issue number. If it is empty, run `gh issue list --label tdd --state open`
  and ask which one to work on.
- The working tree must be clean (`git status`). If it is not, stop and ask; never stash or discard
  someone else's changes.
- Start from an up-to-date `main`.

## 1. Read the issue

Run `gh issue view $ARGUMENTS`. Extract:

- every acceptance criterion as `ACn: <text>`
- the Definition of Done
- the module path the issue names (for example `src/lib/auth/policy.ts`)

If the issue has no acceptance criteria, stop and ask the user to add them. Don't invent them.

## 2. Branch

Create `feature/$ARGUMENTS-<slug>` from `main`, where `<slug>` is 2–4 kebab-case words from the
issue title.

## 3. Explore

Read the files the issue names and their neighbours before planning:

- existing modules in the same `src/lib/<domain>/` folder, and their tests, to copy conventions
  (fixtures at the top of the test file, one `describe` per AC, discriminated-union results)
- `prisma/schema.prisma` for the models and enums involved
- anything the Definition of Done says to reuse. Search for existing helpers before writing new
  ones.

## 4. Plan

Write `docs/plans/<NNN>-<slug>.md` (`NNN` is the issue number, zero-padded to 3 digits) with:

- **Explore findings**: what exists and what you will reuse
- **Approach**: the function signatures and result types
- **Ambiguities**: each unclear point in the issue and how you resolved it
- **Commit plan**: the ordered list of red / green / refactor commits, one cycle per AC (group
  two ACs only when they test the same function and the same branch of logic)

Commit it as `docs(plan): <topic> plan for #$ARGUMENTS`.

## 5. Red → green → refactor, one AC at a time

For each cycle in the commit plan:

1. **Red.** Add tests for this AC only, in a `describe("ACn: <criterion>", …)` block in the unit
   test file next to the module. Run `npx vitest run <test file>` and confirm the new tests fail.
   Commit only the test file:
   `test(<scope>): red — <behaviour> (#$ARGUMENTS)`
2. **Green.** Write the minimum code that makes the tests pass. Run the test file, then `npm test`.
   Commit: `feat(<scope>): green — <behaviour> (#$ARGUMENTS)`
3. **Refactor** when there is duplication or an unclear name. Tests must stay green. Commit:
   `refactor(<scope>): <what> (#$ARGUMENTS)`. Skip the commit if there is nothing worth changing.

`<scope>` is the domain folder name (`auth`, `referrals`, `assistant`, …).

## 6. Quality gates

Run, in order, and fix anything that fails:

```bash
npm run lint && npm run typecheck && npm test
npm run test:coverage
npm run format:check
```

Check that the coverage the Definition of Done asks for is met.

## 7. Record the outcome

Append an **Outcome** section to the plan: what differed from the plan and why, and the final test
count. Commit as `docs(plan): record implementation outcome for #$ARGUMENTS`.

## 8. Pull request

Ask the user before pushing. Then push the branch and open a PR with
`gh pr create --base main` and a body that follows `.github/pull_request_template.md`:

- `Closes #$ARGUMENTS`
- the acceptance criteria as a checked list
- the red → green commit list from `git log --oneline main..HEAD`
- the AI-disclosure block (percentage of the diff that is AI-generated, tool and model, what a
  human checked). Leave the C.L.E.A.R. section for the reviewer.

## Constraints

- Never put implementation code in a red commit, or tests for a later AC in a green commit.
- Never weaken, skip or delete a failing test to get to green. Fix the code, or stop and ask.
- Domain and policy code under `src/lib/` stays pure: no Prisma Client, Next.js or Auth.js
  imports. Enum values come from `@/generated/prisma/enums`; don't redeclare string literals.
- Expected failures return `{ ok: true, … } | { ok: false, error }`. Throw only for programmer
  errors.
- Don't edit `src/generated/**`, `package-lock.json` or applied migrations.
- Never push to `main`, force-push or merge the PR.

## Done when

The PR is open and the following are all true: every AC has a red commit followed by a green
commit, the gates in step 6 pass, and the plan has an Outcome section. Reply with the PR URL, the
commit list and anything the reviewer should look at closely.
