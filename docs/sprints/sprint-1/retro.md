# Sprint 1 retrospective (Nov 22 – Dec 6)

## Facts (from git and GitHub, generated 2026-12-07)

- **Shipped:** 9 PRs merged (#4, #5, #6, #7, #12, #13, #14, #15, #16) and 8 issues closed. Every PR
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

- _to fill in_

**Zheqi:**

- _to fill in_

## What didn't go well

**Zichen:**

- _to fill in_

**Zheqi:**

- _to fill in_

## Action items for Sprint 2

Proposed from the facts above. Confirm or change them at Sprint 2 planning.

1. **Balance ownership.** Zheqi owns the whole referrer feature area and the DB integration tests,
   so both partners ship features with their own commits and PRs.
2. **Async standups** on the sprint's standup issue: at least 3 per partner, aim for daily.
3. **Every PR gets two reviews:** `/review-pr` from a fresh session (writer/reviewer), then the
   partner's C.L.E.A.R. review within 24 hours.
4. **Deploy early.** The Vercel production URL goes live in Sprint 2, not at the end.
