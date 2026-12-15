# Sprint 3 retrospective (Dec 11 – Dec 14)

> Written on the evening of Dec 13, after the last merge, because Dec 14 goes to the video. The
> standup count and the deliverables line are updated on Dec 14. All times are Pacific.

## Facts (from git and GitHub, generated 2026-12-13, 11 pm)

- **Goal met, on its last evening.** The goal was "both roles work end to end on the production URL
  by Dec 13".
  - The referrer stack (#39 → #40 → #41 → #43) merged at 10:25–10:26 pm on Dec 13. Its production
    deploy went green at 10:35 pm.
  - The AI assistant (#51) merged at 10:33 pm and was deployed at 10:40 pm.
  - Both roles now work on https://referflow-mu.vercel.app. The assistant is off there (decision 1
    below) and is shown running locally.
- **Merged to `main`: 18 PRs**, all with merge commits.
  - Dec 11, carried over from Sprint 2: #22, #21 and #29 (12:17–12:30 am), then #31 (1:02 pm).
  - Dec 13, 10:10–10:50 pm: #49, #47, #53, #39, #40, #41, #43, #51, #57, #58, #59, #61, #62 and #63.
    Main's CI and production deploy stayed green throughout.
  - Also merged into the docs branches: #54 (Zheqi's reflection and blog section) and #55 (Zheqi's
    retro sections).
- **Issues closed: 14.**
  - Dec 11: #19, #20, #28 and #30.
  - Dec 13: #33, #34, #35, #36, #37 (the referrer area), #48, #50, #56, #17 and #18.
- **Backlog:**
  - Done: #33–#37, #17, #18, the property tests (#56 → #57, with #62), the AI assistant (#50 →
    #51), both reflections, the blog draft and the video script.
  - Not done: `engines.node` is still `>=24`, not `24.x`, and #38 (auth hardening) is still open.
    The cheap review follow-ups from #21 and #31 never got a PR.
  - Added during the sprint: #48 → #49, which walls test accounts off from real ones (from the #39
    review), and #60, a `callbackUrl` gap that predates the sprint (from the #57 review, open).
  - Left for Dec 14: recording the video, publishing the blog post, and the showcase form.
- **Reviews:**
  - **Zichen on Zheqi's referrer stack:** each of #39, #40, #41 and #43 got a fresh-session
    `/review-pr` review and a partner C.L.E.A.R. review on Dec 11 (4:19–5:37 pm), about 17 hours
    after it opened. Zichen also did a local click-through and ran Stryker on the stack head
    (811/811 killed). There was one blocking item per PR, and each was a missing test that could
    fail.
  - **Zheqi's fixes:** they came on Dec 13 (6:27–6:35 pm), each with a test shown to fail without
    the code it protects. Approved and merged at 10:25 pm.
  - **Zheqi on Zichen's PRs:** approved #49, #47, #53 and #51 on Dec 13 (6:42–7:10 pm). That was
    about 50 hours after #49, #51 and #53 opened, and 66 hours after #47.
  - **Zheqi's 8 PRs opened on Dec 13** (#54, #55, #57, #58, #59, #61, #62, #63): Zichen reviewed
    each within minutes, except #57, which took 4 hours and got a `/review-pr` review plus a
    partner review.
  - **CodeQL:** flagged `js/insecure-randomness` on test data in #43, a false positive because the
    variable was named `secret`. Renaming it cleared the alert.
- **Testing** (`main` at 9dc9578):
  - Unit tests: 714 in 29 files, including 4 property-test files.
  - Integration tests: 47 in 8 files. E2E tests: 62 in 8 files.
  - Stryker: 932/932 mutants killed (100%), up from 546/546 when #31 merged on Dec 11.
  - The property tests found two bugs in `main` that a 100% mutation score had missed:
    `safeCallbackUrl("/\r/")` threw after a correct password, and the capital `ẞ` didn't match `ß`.
  - A real run of the assistant found a bug that the mocked tests couldn't: the Agent SDK's CLI
    rejected the `$schema` key that Zod emits.
- **Commits** (non-merge, all branches, Dec 11–13): Zheqi 44 (8 on Dec 11, 36 on Dec 13), Zichen 20
  (all on Dec 11), Dependabot 3. Neither partner committed on Dec 12. Zheqi had no GitHub activity
  from 12:18 am on Dec 11 to 6:27 pm on Dec 13.
- **Standups** on [#42](https://github.com/tianzach/referflow/issues/42), as of Dec 14, 8:35 pm:
  - Zichen 3 (Dec 11, Dec 12, Dec 13).
  - Zheqi 3 (two on Dec 13, one on Dec 14).
  - Both reached the target of 3 each by Dec 14.

## Planning decisions, and how they turned out

1. **Assistant credential in production:** no production key. Zichen proposed this in the Dec 12
   standup, and nobody objected on #47. The production panel says the assistant isn't turned on,
   and the video shows it running locally on a developer's own Claude Code sign-in.
2. **Feature freeze at the end of Dec 13:** held. #51, the last feature, merged at 10:33 pm.
   Everything after it was tests, the #17 and #18 fixes, the two bugs from the property tests, and
   docs.
3. **Deliverables split:** as proposed.
   - Zichen drafted the blog post, the video script, the showcase answers and the evidence index.
   - Zheqi wrote blog section 6, added a paragraph to section 4 on the property tests (#61), and
     updated the index after the merges.
   - Each wrote their own reflection.
   - Recording is on Dec 14.

## Sprint 2 action items, checked

1. **Merge the approved backlog first on Dec 11:** ✅ #22 → #21 → #29 just after midnight, then #31.
2. **Review within 24 hours, both ways:**
   - ✅ Zichen reviewed the stack in about 17 hours.
   - ❌ Zheqi's reviews took about 50 hours, and the fixes on the stack took about 49 hours after
     the reviews.
3. **Standups, 3 each by Dec 14:** ✅ Zichen. ✅ Zheqi, but two of the three came on Dec 13.
4. **Smaller PRs, one at a time:** partly.
   - #51 and #57 both changed the lockfile and conflicted. Test-merging found it before either
     merged, and Zheqi merged `main` into #57 after #51 landed.
   - The referrer area stayed a stack of four PRs.
5. **Feature freeze on Dec 13:** ✅

## What went well

<!-- Each partner adds bullets under their own name. -->

**Zichen:**

- Same-day reviews of the stack paid off, with the fresh-session `/review-pr` first and my own pass
  second. All four blocking items were the same kind of gap: a behaviour that no test would notice
  breaking. Every fix came back as a test that had been seen to fail.
- The merge evening was mechanical. Before anything merged, every open branch was test-merged
  with `git merge-tree`, and the one real conflict (`policy.test.ts` between #43 and #51) was
  resolved once and replayed with `rerere`. Fourteen PRs reached `main` in 40 minutes, and CI and
  the production deploy stayed green.
- Each layer of testing found something the layer before it couldn't. A real assistant run found
  the `$schema` bug that the mocked tests missed. Then Zheqi's property tests found two bugs in my
  code (#27's `safeCallbackUrl`, #31's `normalize`) after Stryker was already at 100%.

**Zheqi:**

- Every fix for Zichen's four blocking items came back as a test I had first seen fail, and that
  habit kept finding tests that couldn't. The quota race test ("with one slot left, 10 approvals at
  once approve exactly one") passed with the advisory lock removed. Prisma opens connections on
  demand, so the approvals never overlapped. With ten connections opened first, all ten got through
  without the lock.
- The property tests (#57) found two bugs in `main` that a 100% Stryker score had let through: a
  `callbackUrl` of `/\r/` crashed sign-in after a correct password, and the capital `ẞ` didn't
  match `ß` in company names. Each got its own red → green pair. #62 then sharpened the two
  properties that Zichen's review showed a mutant could slip past.
- Before the merge evening I merged all eleven open PRs into one local branch and ran the whole
  suite on it: 699 unit, 45 integration and 62 E2E tests, and Stryker at 922/922. It predicted all
  three conflicts. I fixed the two on my side (#57's lockfile and #59's import) within minutes of
  #51 merging.
- My last two backlog items, #17 and #18, went in before the freeze, each red → green (#58, #59).

## What didn't go well

**Zichen:**

- Nothing merged between Dec 11 afternoon and Dec 13 evening. My four PRs were waiting for review
  and the referrer stack was waiting for its fixes, so both roles were on production for only one
  evening before the video. I only nudged on the evening of Dec 12. A call that morning would
  have saved a day.
- I spent Dec 12 waiting. `engines.node` and #38 were on my list and could have gone in while the
  reviews were pending. Both are still open.
- #51 and #57 both rewrote the lockfile, against our own Sprint 2 action item. Test-merging caught
  it early, but it still cost a merge round.

**Zheqi:**

- I went quiet from 12:18 am on Dec 11 to 6:27 pm on Dec 13. Zichen's PRs waited about 50 hours
  for my review (#47 waited 66), and my fixes to the stack came 49 hours after his reviews. So our
  Sprint 2 action item on 24-hour reviews failed on my side, and both roles were on production for
  only one evening before the video.
- My first Sprint 3 standup came on Dec 13, and two of my three landed on the same day. That's the
  Sprint 2 gap again, not the daily rhythm we agreed on.
- I opened eight PRs in one evening, which moved the review load onto Zichen on the last night.
  Twice my push landed seconds after he had merged the PR (#54 and #57), so those commits needed
  follow-up PRs (#61 and #62). A one-line "one more commit coming" on the PR would have avoided
  both.
- The stack of four PRs meant every review fix had to be merged up through the branches above it,
  and #58 and #59 had to be stacked on #43 to get in before the freeze.

## If there were a Sprint 4

1. **Security first:** #60, the decoded `//` gap in `safeCallbackUrl`, with the stronger property
   oracle. Then #38.
2. **The follow-ups agreed in the writer responses on #39–#43:**
   - `isFindable` and `summarizeQuota`;
   - showing the `CHANGED` message;
   - one quota loader;
   - moving `timelineLabel` into `src/lib`;
   - a deterministic `CHANGED` test.
3. **Toolchain:** `engines.node` to `24.x` with a from-scratch lockfile, then Dependabot #44–#46
   one at a time.
4. **Process:** agree at planning that an open PR gets a ping after 24 hours and a call after 36,
   rather than finding the gap in the retro.
