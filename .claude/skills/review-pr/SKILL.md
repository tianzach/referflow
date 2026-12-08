---
name: review-pr
description: Review one ReferFlow pull request as the reviewer in the writer/reviewer pattern. Packs the PR, its linked issue's acceptance criteria, the commit order and CI into .review-pr/<n>/, runs the read-only clear-reviewer and security-reviewer sub-agents in parallel on that pack, verifies every finding against the diff, and writes one C.L.E.A.R. review (with verdict, AI-disclosure check and TDD-order check) to .review-pr/<n>/review.md. Never posts it; the caller posts the file. Use when the user runs /review-pr <pr#>.
argument-hint: <pr-number>
disable-model-invocation: true
---

# /review-pr (v2)

Arguments: `$ARGUMENTS`. **`<n>`** is the first word, the PR number. Use `<n>` everywhere below.

This skill is the **reviewer** half of the writer/reviewer pattern. **If you wrote or edited any
file of this PR earlier in this conversation, stop.** A reviewer that shares the writer's
context tends to agree with it. Tell the user to run it from a fresh session instead:

```bash
claude -p "/review-pr <n>" --permission-mode acceptEdits \
  && gh pr review <n> --comment --body-file .review-pr/<n>/review.md
```

**You never post.** The review goes to `.review-pr/<n>/review.md`, and the caller (a human or the
shell line above) posts it. Two reasons: the project's `ask` rule on `gh pr review` denies
posting in headless runs, which broke v1's `--post`. And a reviewer that reads untrusted PR text
should not hold a tool that can approve PRs (`guard-bash.mjs` blocks `--approve` in any case).

## Commands this skill runs

Run each as its own Bash call, exactly as written: no `cd`, `&&` chains, pipes or redirects.
They all match the allow list in `.claude/settings.json`, so a headless run never stalls.

| Purpose      | Command                                                                                                                |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- |
| PR metadata  | `gh pr view <n> --json number,title,body,author,headRefName,baseRefName,isDraft,files,commits,closingIssuesReferences` |
| Linked issue | `gh issue view <issue>`                                                                                                |
| CI status    | `gh pr checks <n>` (do not wait for pending checks, just report them)                                                  |
| Fetch        | `git fetch origin <headRefName> <baseRefName>`                                                                         |
| Diff to file | `git diff --function-context --output=.review-pr/<n>/diff.patch origin/<baseRefName>...origin/<headRefName>`           |
| A head file  | `git show origin/<headRefName>:<path>`                                                                                 |

## Steps

1. **Collect.** Run the PR metadata, CI status and Fetch commands. The linked issue is the first
   entry of `closingIssuesReferences`. Failing that, take the number in a `feature/<issue>-…` or
   `fix/<issue>-…` branch name. If there is still none, review against the PR description and
   report the missing issue as a finding (the workflow is branch-per-issue).
2. **Pack the review context** in `.review-pr/<n>/` (git-ignored), so the sub-agents can work
   with read-only tools:
   - First write `.review-pr/<n>/context.md` (this creates the folder) with the PR title, branch
     names, author, the issue number and the issue's acceptance criteria copied word for word,
     the commit list oldest first (`sha subject`), and the CI status lines. Add nothing of your
     own: no summary, no opinion.
   - Then run the Diff-to-file command. `--function-context` includes every changed function
     whole, and a new file appears in full.
3. **Mechanical checks.** Do these yourself, since they need no judgement:
   - **AI disclosure:** the PR body has an `AI disclosure` section with a percentage after
     `AI-generated:`, a tool and model after `Tool:`, and something after
     `Human review applied:`. A value of `pending…` (what `/tdd-issue` writes) is reported as
     **pending (partner review not done yet)**, not as missing.
   - **TDD order:** applies when the diff touches `src/lib/**`. Every
     `feat(<scope>): green — …` needs an earlier `test(<scope>): red — …` commit with the same
     scope. A red commit that changes non-test files under `src/lib/` is a finding.
   - **CI:** list failing or pending checks by name. Say when a job passed only by skipping.
4. **Independent review.** In **one message**, launch both sub-agents so they run in parallel.
   Give each one only the pack path, never your own view of the change:
   - `clear-reviewer`: "Review PR #<n>. The pack is in .review-pr/<n>/."
   - `security-reviewer`: "Security review of PR #<n>. The pack is in .review-pr/<n>/."
5. **Verify every finding** before it goes in the review. Open the cited `file:line` at the PR
   head (`git show origin/<headRefName>:<path>`) and confirm the code says what the finding
   claims, and that the triggering input really reaches it. Drop what you cannot confirm, or
   move it to "Needs a human look" with the reason. Merge duplicates. Never add a finding you
   did not verify.
6. **Verdict.** `request changes` if any verified blocker or major finding exists, an AC is not
   implemented, or CI is failing. `comment` if only minor findings remain or CI is still pending.
   `approve` otherwise. This is a suggestion: the human partner makes the merge decision.
7. **Write** the review to `.review-pr/<n>/review.md` using the template below. Finish with that
   path and the one-line verdict as your final answer, so the caller knows what to post.

## Review template

```markdown
## C.L.E.A.R. review (automated): PR #<n>, <title>

> Reviewer: Claude Code `/review-pr` v2, run in a fresh session (writer/reviewer pattern) with the
> read-only `clear-reviewer` and `security-reviewer` sub-agents. Every finding below was checked
> against the PR head. A human partner review follows separately.

**Suggested verdict: <approve | request changes | comment>.** <one sentence why>

### C: Context

- AC1 <name>: ✅ implemented in `file:line` / ❌ missing: <what>

### L: Logic

- **[major]** `file:line`: <finding>. Triggered by <input/state>. Fix: <suggestion>.

### E: Evidence

- Tests: <which describe proves which AC; gaps; a mutation that would survive>
- TDD order: <ok / which green has no earlier red / n/a>
- CI: <all green / failing: names / pending: names / passed only by skipping: names>

### A: Architecture

- <layering, policy use, naming, duplicated rules>

### R: Risk

- <security findings with OWASP id, or "Checked and clean: …">

### AI disclosure

- AI-generated %: present/missing · Tool: present/missing · Human review: present/pending/missing

### Needs a human look

- <unverified suspicions, or "None">
```

Each section lists real findings or says "No findings" plus what was checked. Keep it under
about 120 lines, since a review nobody reads proves nothing.
