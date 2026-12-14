# Sprint 2 retrospective (Dec 7 – Dec 10)

## Facts (from git and GitHub, generated 2026-12-11)

- **Goal not met.** The goal was "usable end to end by both roles on a public Vercel URL". At the
  end of Dec 10:
  - Auth was on `main`, and the candidate flow (#29) was built and approved.
  - On the referrer side, the profile (#33) was built and the queue (#34) and pipeline actions
    (#35) were written on Dec 10, all unmerged. They went up for review as #39, #40 and #41 just
    after midnight, stacked on #29. Notes and feedback (#36) hadn't started.
  - The production URL was live, and its database was migrated and seeded. But the deployed build
    predated the new demo password, so the demo sign-in failed until the next production deploy.
- **Merged to `main`:** 3 PRs, #32 → #25 (Sprint 1 record, Sprint 2 plan) and #27 (auth), all on
  the evening of Dec 9. 1 issue closed (#26). #23 closed when #25 merged and was reopened for the
  rest of its ACs.
- **Approved but not merged at sprint end:** #21 (hooks, `/review-pr`, reviewer sub-agents), #22
  (CI/CD, security gates, deploys), #29 (candidate requests) and #31 (Stryker). Zheqi approved
  #21 and #22 on Dec 9, and #29 and #31 late on Dec 10.
- **Reviews:**
  - Every Zichen PR got an automated `/review-pr` review from a fresh session (#21, #22, #27,
    #29) and Zheqi's C.L.E.A.R. review (6 approvals: #21, #22, #25, #27, #29, #31).
  - Zichen approved Zheqi's #32.
  - The CI AI review (claude-code-action) ran for real on #22.
  - The first partner review came on Dec 9, two days after #21 and #22 were opened.
- **Testing:**
  - Stryker took `src/lib` from 96.36% to 100% mutation score and found a real case-folding bug
    in the company and role matching.
  - The first DB-backed integration tests went into `tests/integration/` and run in CI.
  - #29's E2E suite has 45 tests.
- **Commits** (non-merge, all branches, Dec 7–10): Zichen 59, Zheqi 32. 5 of Zheqi's are on their
  HW5 standup branch, and 25 are the referrer profile (Dec 9–10), queue and pipeline work (Dec 10).
- **Standups** on [#24](https://github.com/tianzach/referflow/issues/24):
  - Zichen 3 (Dec 8, Dec 9, Dec 10; the last was posted just after midnight).
  - Zheqi 2 (Dec 9, Dec 10).
  - The target was 3 each.

## What went well

<!-- Each partner adds bullets under their own name. -->

**Zichen:**

- The writer/reviewer split found real bugs that CI didn't. `/review-pr` caught production
  migrations that could be skipped (#22), an unenforced sign-in rate limit under parallel
  guesses (#27) and an untested withdraw re-check (#29). Zheqi's reviews then caught what the
  automated reviewer missed: the combined-short-flag bypass of the Bash guard, a prompt-injection
  path into the CI review, and Vercel building on Node 26 while CI tests on 24.
- Working in one worktree per issue let auth, candidate pages, CI/CD and Stryker move in
  parallel. Merging `main` into three branches on Dec 9 didn't disturb the others.
- Deploying early paid off. Neon, Vercel, the GitHub environments and the subscription-token AI
  review were all wired up and verified on Dec 7, so the production job only has to run.

**Zheqi:**

- Re-running each claim before approving made my reviews evidence, not opinion. I replayed the red
  → green commits, and re-ran #29's race tests with the lock or the status re-check taken out (both
  failed). That is how the Bash-guard bypass (#21), the CI reviewer's auto mode and the Node 26
  build (#22) turned up.
- The referrer area sits on Sprint 1's pure rules (the status machine, my quota guard, the policy
  layer) without changing them, so most of #33–#35 was wiring plus tests, with a red before every
  green.
- The five referrer issues (#33–#37) went up with testable acceptance criteria the evening the plan
  was accepted.

## What didn't go well

**Zichen:**

- I opened six PRs in two days, and none merged until Dec 9 evening, because `main` needs a
  partner approval. I should have agreed a review window on day one, and sent smaller PRs one at
  a time, not a stack that also conflicted on the lockfile.
- The referrer area could only start once auth merged on Dec 9, so it was written in the
  sprint's last two days and the goal slipped. The plan put all of it behind auth, which I owned.
- My third standup went up a few minutes after midnight.

**Zheqi:**

- I started reviewing on Dec 9, two days after #21 and #22 opened, so nothing merged until that
  evening and the referrer work was squeezed into the sprint's last two days. The goal slipped
  partly on my side.
- My standups came late: one on Dec 9, then two on the evening of Dec 10 (Pacific), which GitHub
  dates Dec 11. Posting daily from Dec 7 would have kept them inside the sprint.
- Five review worktrees, each with its own `node_modules`, filled my disk on Dec 9. The local
  Postgres crashed and two review runs were lost. I now keep one worktree and remove each after its
  PR.

## Action items for Sprint 3

Proposed from the facts above. Confirm or change them at Sprint 3 planning.

1. **Merge the approved backlog first**, on Dec 11, in the order the reviews gave: #22 → #21 →
   #29 → #31, then retarget #39 to `main`.
2. **Review within 24 hours, both ways.** Zichen reviews Zheqi's stack in order: #39, #40, #41.
3. **Standups:** 3 each by Dec 14, starting Dec 11.
4. **Smaller PRs, merged one at a time.** No more than one open PR per partner that rewrites the
   lockfile.
5. **Feature freeze on Dec 13**, so Dec 14 goes to the video, the blog post, the reflections and
   this retro's successor.
