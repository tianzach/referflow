# Sprint 3 planning (Dec 11 – Dec 14)

> **Status: draft, proposed by Zichen on 2026-12-11.** It is accepted when Zheqi has reviewed
> this PR. Change owners, scope or decisions directly in the review. The project is due Dec 15,
> 11:59 pm.

## Goal

**Both roles work end to end on the production URL by Dec 13, and Dec 14 goes to the
deliverables.** A referrer sets a profile, works the queue, moves a request through the pipeline
and leaves notes and feedback. The candidate sees each change and the feedback on the live site.
The blog post, the video, both reflections and the showcase form are done by Dec 14.

## Carried over from Sprint 2

Approved PRs, merged first on Dec 11 in this order (from the reviews' merge notes):

1. #22 CI/CD and security gates, with the AI-review permission fix from Zheqi's follow-up 1.
   Its first production deploy also fixes the live demo sign-in.
2. #21 Claude Code tooling.
3. #29 candidate requests, then #31 Stryker (it keeps #29's exported `normalize` with #31's case
   folding).
4. Branch protection: also require `Secrets scan (Gitleaks)`, `Dependency audit (npm audit)`,
   `SAST (CodeQL)` and `CodeQL` (Zheqi's #22 follow-up 2).
5. Retarget #39 to `main`. Zheqi's stack (#39 ← #40 ← #41 ← #43) then merges in order, each after
   Zichen's review.

## Backlog

Every feature issue follows the [Definition of Done](../../process/definition-of-done.md).

| #   | Issue                                                                                            | Owner  | Depends on |
| --- | ------------------------------------------------------------------------------------------------ | ------ | ---------- |
| 33  | Referrer profile ([PR #39](https://github.com/tianzach/referflow/pull/39))                       | Zheqi  | #29        |
| 34  | Referrer review queue and request page ([PR #40](https://github.com/tianzach/referflow/pull/40)) | Zheqi  | 33         |
| 35  | Referrer pipeline actions ([PR #41](https://github.com/tianzach/referflow/pull/41))              | Zheqi  | 34         |
| 36  | Private notes and interview feedback ([PR #43](https://github.com/tianzach/referflow/pull/43))   | Zheqi  | 34         |
| 37  | Integration tests for the referrer server actions (with each PR above)                           | Zheqi  | 33–36      |
| 17  | Feedback on a CLOSED request only if it was referred (small, TDD)                                | Zheqi  | 36         |
| 18  | Rename one of the two `canSubmitRequest` exports (small refactor)                                | Zheqi  | none       |
| new | Property-based tests with `fast-check` on the domain rules (+3 bonus)                            | Zheqi  | none       |
| new | AI assistant with the Claude Agent SDK: JD/resume match, referral blurb, prep checklist          | Zichen | #29        |
| new | `engines.node` to `24.x`, so Vercel builds on the Node version CI tests (#22 follow-up 3)        | Zichen | #31        |
| 38  | Auth hardening: per-IP limits, prune `SignInAttempt`, quieter logs (if time allows)              | Zichen | none       |
| new | Review follow-ups from #21 and #31 that are cheap: the Bash-guard allow list, the İ fold         | Zichen | #21, #31   |
| new | Blog post (pair), video (5–10 min), showcase form                                                | both   | app done   |
| —   | Individual reflections (500 words each)                                                          | each   | none       |

The AI assistant is PRD user story 3. Its domain part (output validation, #10) is already on
`main`, so this issue adds the Agent SDK call, the route handler and the candidate UI.

## Decisions to make at planning

1. **AI assistant credential in production.** The Agent SDK needs an `ANTHROPIC_API_KEY` for a
   deployed feature: the subscription token we use for the CI review is for our own developer
   use, not for app traffic. _Proposal:_ build it behind the key, so without one the panel says
   the assistant is off. Decide by Dec 12 whether we add a small, spend-capped key to show it
   live, or show it only in the video.
2. **Feature freeze:** Dec 13, end of day (Pacific). After that, only fixes.
3. **Deliverables split.** _Proposal:_ Zichen drafts the blog post outline and records the
   candidate, CI/CD and Claude Code part of the video. Zheqi records the referrer part and edits
   the blog post. Both review the whole before it goes out.

## Risks

- **Time:** four days, with the referrer pipeline still to build. If #35 or #36 slips past Dec
  13, the video shows what is on `main` and the retro says so.
- **Standups:** the course needs 3 per partner per sprint. In Sprint 2 Zheqi posted 2, so Sprint
  3's 3 each are the ones we can still get right.
- **Review latency:** every PR still needs the partner's approval to merge. 24 hours is too slow
  for a four-day sprint, so aim for the same day.

## Standups

Posted on [#42 Sprint 3 standups](https://github.com/tianzach/referflow/issues/42). At least 3 per
partner, by Dec 14.
