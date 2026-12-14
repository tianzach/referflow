# Sprint 1 retrospective (Nov 22 – Dec 6)

## Facts (from git and GitHub, generated 2026-12-07)

- **Shipped:** 9 PRs merged (#4, #5, #6, #7, #12, #13, #14, #15, #16) and 7 issues closed (#1, #2, #3, #8, #9, #10, #11). Every PR
  was merged with a merge commit, so the `red → green → refactor` history survives.
- **TDD:** 4 domain features built red-first: the status machine (#2), the quota and duplicate guard
  (#3), access policy (#9) and AI output validation (#10). 292 unit tests, 100% coverage on
  `src/lib/**` (the gate is 70%).
- **CI:** lint, format, typecheck, unit + coverage, Playwright E2E and `npm audit` are green on
  `main`.
- **Claude Code:** `CLAUDE.md` with `@imports` (5 commits of evolution), a permission allow/ask/deny
  list, the `/tdd-issue` skill iterated v1 → v2 on real issues (permission denials dropped from 7
  to 0 after the checkpoint), Playwright MCP shared via `.mcp.json`, and annotated session logs
  in `docs/session-logs/`.
- **Follow-ups opened:** #17 (feedback on CLOSED only if referred), #18 (two `canSubmitRequest`
  exports).
- **Balance:** non-merge commits by author, Zichen 82 and Zheqi 17. PR reviews: 1 each.
- **Missing:** no standups were recorded in the repo, and there is no running app yet beyond the landing page.

## What went well

<!-- Each partner adds bullets under their own name. -->

**Zichen:**

- `/tdd-issue` went from v1 to v2 on real issues (#9, #10). v1's run hit 7 permission denials;
  v2 settles the behaviour questions at a checkpoint before any test, and had none after it. Every
  domain feature kept its red → green → refactor history, because we merge with merge commits.
- Keeping the domain pure in `src/lib/` made 100% coverage cheap, and later layers reuse the same
  rules: the policy functions and the status machine share `partyOf`.
- Playwright MCP gave Claude eyes on the running app. On #11 it caught text still rendering in
  Arial although the JSX said `font-sans`, which no type check or unit test could see.

**Zheqi:**

- Plan mode before any code on #3 kept the quota guard small: four red → green pairs and two
  refactors (10 TDD commits in PR #6), and the plan file records what changed against the plan.
- Replaying the status machine's TDD history commit by commit gave my PR #5 review real evidence.
  Each red failed for the expected reason, and both refactors kept the test count.
- Checking my own PR on GitHub showed that the session-log renderer turned parts of both logs into
  code blocks. The fix (`aaa3847`) went into the shared script, so both partners' logs render.

## What didn't go well

**Zichen:**

- I did most of the sprint myself (82 of the 99 non-merge commits) instead of splitting whole
  feature areas at the start, and we reviewed one PR each.
- Toolchain traps cost several rounds: the npm mirror kept dropping rolldown's native bindings from
  the lockfile, and Prisma 7's `migrate dev` no longer runs `generate`. Both are now in `CLAUDE.md`.
- We ended with no standups in the repo and no running app beyond the landing page. The plan lived
  in chat, not in issues.

**Zheqi:**

- All my work came in two days (1 commit on Nov 23, 16 on Nov 24), and I had no repo activity
  from Nov 25 to Dec 6. That's why I have 17 of the 99 non-merge commits on `main`.
- I posted no standups during the sprint.
- I reviewed one PR (#5).

## Action items for Sprint 2

Proposed from the facts above. Confirm or change them at Sprint 2 planning.

1. **Balance ownership.** Zheqi owns the whole referrer feature area and the DB integration tests,
   so both partners ship features with their own commits and PRs.
2. **Async standups** on the sprint's standup issue: at least 3 per partner, aim for daily.
3. **Every PR gets two reviews:** `/review-pr` from a fresh session (writer/reviewer), then the
   partner's C.L.E.A.R. review within 24 hours.
4. **Deploy early.** The Vercel production URL goes live in Sprint 2, not at the end.
