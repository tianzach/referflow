---
name: review-pr
description: Review one ReferFlow pull request as the reviewer in the writer/reviewer pattern. Reads the PR, its linked issue's acceptance criteria, the commit order and CI. Runs the clear-reviewer and security-reviewer sub-agents in parallel, verifies every finding against the diff, and writes a single C.L.E.A.R. review with a verdict, an AI-disclosure check and a TDD-order check. Posts it as a PR review comment only when allowed. Use when the user runs /review-pr <pr#> [--post].
argument-hint: <pr-number> [--post]
disable-model-invocation: true
---

# /review-pr (v1)

Arguments: `$ARGUMENTS`

- **`<n>`** is the first word of the arguments, the PR number. Use `<n>` everywhere below.
- **`--post`** means post the review without asking (headless runs). Without it, show the draft
  and ask before posting.

This skill is the **reviewer** half of the writer/reviewer pattern. **If you wrote or edited any
file of this PR earlier in this conversation, stop.** Tell the user to run the review from a fresh
session instead, because a reviewer that shares the writer's context tends to agree with it:

```bash
claude -p "/review-pr <n> --post" --allowedTools "Bash(gh pr review:*)"
```

## Commands this skill runs

Run each as its own Bash call, exactly as written (no `cd`, `&&` chains or pipes). Each one then
matches `.claude/settings.json` and the run doesn't stall on permission prompts.

| Purpose        | Command                                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| PR metadata    | `gh pr view <n> --json number,title,body,author,headRefName,baseRefName,isDraft,files,commits,closingIssuesReferences` |
| Diff           | `gh pr diff <n>`                                                                                                       |
| Linked issue   | `gh issue view <issue>`                                                                                                |
| CI status      | `gh pr checks <n>` (do not wait for pending checks, just report them)                                                  |
| A file at head | `git show origin/<headRefName>:<path>` (run `git fetch origin <headRefName>` first if missing; ask)                    |
| Post (ask)     | `gh pr review <n> --comment --body-file -` with the review in a heredoc                                                |

## Steps

1. **Collect.** Run PR metadata, diff and CI status. The linked issue is the first entry of
   `closingIssuesReferences`. If that list is empty, take the number in a `feature/<issue>-…` or
   `fix/<issue>-…` branch name. If there is still no issue, say so: the review then checks the PR
   description instead of ACs, and the missing issue is itself a finding (branch-per-issue
   workflow).
2. **Mechanical checks** (do these yourself, they don't need judgement):
   - **AI disclosure:** the PR body has an `AI disclosure` section with a percentage after
     `AI-generated:`, a tool and model after `Tool:`, and a yes/no plus what was checked after
     `Human review applied:`. Report each field as present or missing.
   - **TDD order:** applies when the diff touches `src/lib/**`. Walk `commits` oldest first. Every
     `feat(<scope>): green — <behaviour>` needs an earlier `test(<scope>): red — …` commit with the
     same scope. A red commit that changes non-test files under `src/lib/` is a finding.
   - **CI:** list failing or pending checks by name.
3. **Independent review.** In **one message**, launch both sub-agents so they run in parallel:
   - `clear-reviewer` with: "Review PR #<n> (issue #<issue>) for Context, Logic, Evidence and
     Architecture."
   - `security-reviewer` with: "Security review of PR #<n> (issue #<issue>)."
     Give them only the numbers, not your own opinion of the change. They read the diff themselves.
4. **Verify every finding** before it goes in the review. Open the cited `file:line` at the PR head
   and confirm the code says what the finding claims, and that the triggering input really reaches
   it. Drop findings you cannot confirm, or move them to "Needs a human look" with the reason.
   Merge duplicates. Never add a finding you did not verify.
5. **Verdict.** `request changes` if any verified blocker or major finding exists, or an AC is not
   implemented, or CI is failing. `comment` if only minor findings remain or CI is still pending.
   `approve` otherwise. This is a recommendation: the human partner decides on the merge, so
   never post with `--approve` or `--request-changes`.
6. **Write the review** in the template below, then show it to the user. Post it with the Post
   command if `--post` was given or the user says yes. Report the review URL from `gh`'s output.

## Review template

```markdown
## C.L.E.A.R. review (automated): PR #<n>, <title>

> Reviewer: Claude Code `/review-pr` v1, run in a fresh session (writer/reviewer pattern) with the
> `clear-reviewer` and `security-reviewer` sub-agents. Every finding below was checked against
> the diff. A human partner review follows separately.

**Suggested verdict: <approve | request changes | comment>.** <one sentence why>

### C: Context

- AC1 <name>: ✅ implemented in `file:line` / ❌ missing: <what>

### L: Logic

- **[major]** `file:line`: <finding>. Triggered by <input/state>. Fix: <suggestion>.

### E: Evidence

- Tests: <which describe proves which AC; gaps; a mutation that would survive>
- TDD order: <ok / which green has no earlier red>
- CI: <all green / failing: names / pending: names>

### A: Architecture

- <layering, policy use, naming, duplicated rules>

### R: Risk

- <security findings with OWASP id, or "Checked and clean: …">

### AI disclosure

- AI-generated %: present/missing · Tool: present/missing · Human review: present/missing

### Needs a human look

- <unverified suspicions, or "None">
```

Each section lists real findings or says "No findings" plus what was checked. Keep it under
about 120 lines, since a review nobody reads proves nothing.
