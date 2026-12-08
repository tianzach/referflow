# Sprint 2 planning (Dec 7 – Dec 10)

> **Status: draft, proposed by Zichen on 2026-12-07.** It is accepted when Zheqi has reviewed
> this PR. Change owners, scope or decisions directly in the review. Issues are created from the
> backlog once it is agreed.

## Goal

**ReferFlow is usable end to end by both roles on a public Vercel URL.** A candidate signs up,
submits a referral request and follows its status. A referrer sets companies and a quota, works
the queue, moves requests through the pipeline and leaves notes and feedback. Every stage of the
CI/CD pipeline is green.

## Backlog

Every feature issue follows the [Definition of Done](../../process/definition-of-done.md),
including its security acceptance criteria. Server actions follow `docs/architecture.md`:
authenticate → Zod → policy → domain function → Prisma transaction → revalidate.

| #   | Issue                                                                                                                                                                      | Owner  | Depends on |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- |
| 19  | Claude Code tooling: hooks, `/review-pr`, reviewer sub-agents ([PR #21](https://github.com/tianzach/referflow/pull/21))                                                    | Zichen | none       |
| 20  | CI/CD and security gates: Gitleaks, CodeQL, AI review, Vercel preview/prod ([PR #22](https://github.com/tianzach/referflow/pull/22))                                       | Zichen | none       |
| new | **Auth:** Auth.js sign-up and sign-in, role chosen at sign-up, `src/proxy.ts` route protection, seeded demo candidate and referrer accounts, rate-limited sign-in          | Zichen | none       |
| new | **Deploy:** Neon Postgres (prod + preview branch), Vercel project, GitHub secrets, first production URL                                                                    | Zichen | 20         |
| new | **Candidate: new request.** Form + server action (Zod, duplicate-active guard, referrer must accept the company), picking a referrer by company                            | Zichen | Auth       |
| new | **Candidate: my requests.** List with status, plus a detail page with the `StatusChange` timeline and `InterviewFeedback` (never `PrivateNote`)                            | Zichen | Auth       |
| new | **Referrer: profile.** Companies, monthly quota and accepting-requests toggle (server action + Zod + policy)                                                               | Zheqi  | Auth       |
| new | **Referrer: review queue.** Incoming requests for me only, filters by status, quota usage this month                                                                       | Zheqi  | Auth       |
| new | **Referrer: pipeline actions.** Approve (quota guard), decline (reason required), referred / interviewing / offer / closed, each writing `StatusChange` in one transaction | Zheqi  | queue      |
| new | **Referrer: notes and feedback.** `PrivateNote` (author-only) and `InterviewFeedback` (candidate-visible), with a policy test for each                                     | Zheqi  | queue      |
| new | **Integration tests:** Postgres service container in CI, `tests/integration/` for the server actions (quota, duplicate, transitions, notes visibility)                     | Zheqi  | none       |
| 17  | Feedback on a CLOSED request only if it was referred (TDD, small)                                                                                                          | Zheqi  | none       |
| 18  | Rename one of the two `canSubmitRequest` exports (refactor, small)                                                                                                         | Zheqi  | none       |

**Parallel work:** the candidate and referrer areas share only the auth layer and the schema, so
after Auth merges they run in parallel: one worktree per issue (`CLAUDE.md` → Parallel work).
Each partner uses `/tdd-issue` for the domain or policy part of their issues, and the other
partner reviews.

## Decisions to make at planning

1. **Sign-in method.** Auth.js Credentials (email + password, with `passwordHash` already in the
   schema) needs JWT sessions, because Auth.js doesn't run Credentials with database sessions.
   GitHub OAuth works with database sessions, but graders would need to use their own GitHub
   account. _Proposal:_ Credentials + JWT, plus a "sign in as demo candidate / referrer" option
   for graders, and update the `CLAUDE.md` decision to match.
2. **Picking a referrer.** The candidate picks a referrer from those accepting requests for that
   company. _Proposal:_ yes, with the list filtered by company, so requests are always addressed
   to one referrer.
3. **Review SLA.** Partner review within 24 hours, and nobody merges their own PR without it.

## Risks

- **Time:** the deadline is Dec 15. Sprint 3 needs the app working by Dec 10, so the blog post
  and video have something to show.
- **Secrets:** the deploy, AI review and AI assistant need `VERCEL_*`, `*_DATABASE_URL` and
  `ANTHROPIC_API_KEY`. Until they are set, those jobs only warn.
- **Contribution balance:** grades can move ±10%. Owners above are split so both partners ship
  a whole feature area with their own commits, PRs and reviews.

## Standups

Posted on [#24 Sprint 2 standups](https://github.com/tianzach/referflow/issues/24). At least 3 per partner, by Dec 10.
