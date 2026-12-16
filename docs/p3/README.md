# Project 3: evidence index

_ReferFlow, Zichen Tian and Zheqi Lv. Each row of the Project 3 checklist in
[`docs/REQUIREMENTS.md`](../REQUIREMENTS.md) points to where its evidence lives. PRs and issues are
linked by number. PRs still open when this was written are marked "open"._

## Deliverables in this folder

| File                                             | What                                                                                                                                                          |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`blog-post.md`](./blog-post.md)                 | The pair blog post, [published on dev.to](https://dev.to/zheqi_lv_b61e376e2dab34d7/what-we-learned-building-a-full-stack-app-as-a-pair-with-claude-code-586h) |
| [`demo-video-script.md`](./demo-video-script.md) | Script and shot list for the demo video ([the video](https://drive.google.com/file/d/1jdE66Xi9AV0ww9eLhwWWUvx88TurVMQs/view))                                 |
| [`showcase.md`](./showcase.md)                   | Answers for the showcase Google Form                                                                                                                          |
| [`thumbnail.png`](./thumbnail.png)               | 1280×720 thumbnail for the showcase                                                                                                                           |
| [`reflection-zichen.md`](./reflection-zichen.md) | Zichen's individual reflection (about 500 words)                                                                                                              |
| [`reflection-zheqi.md`](./reflection-zheqi.md)   | Zheqi's individual reflection (about 500 words)                                                                                                               |

## 1. Application quality and architecture

| Requirement                    | Evidence                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| A real problem                 | [`docs/PRD.md`](../PRD.md)                                                                                                           |
| Two roles                      | Candidate (#28 → PR #29) and referrer (#33–#36 → PRs #39, #40, #41, #43); one central policy layer in `src/lib/auth/policy.ts`       |
| Next.js, Postgres, Auth.js     | [`docs/architecture.md`](../architecture.md); auth in #26 → PR #27                                                                   |
| Public URL and preview deploys | https://referflow-mu.vercel.app. Every PR gets a "Preview deploy (Vercel)" check; production deploys only from `main` (#20 → PR #22) |

## 2. Claude Code mastery

| Requirement                             | Evidence                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLAUDE.md` with `@imports`             | [`CLAUDE.md`](../../CLAUDE.md) imports the PRD, the architecture and `AGENTS.md`. Its history: `git log --oneline -- CLAUDE.md` (18 commits since `/init` on Nov 22)                                                                                                                                                                                                                         |
| Auto-memory                             | [`docs/claude-workflow/memory.md`](../claude-workflow/memory.md): what goes in `CLAUDE.md` and what goes in per-developer auto-memory                                                                                                                                                                                                                                                        |
| Two skills, one iterated v1 → v2        | `/tdd-issue` (HW5, PR #14) and `/review-pr` (PR #21). Each has a `CHANGELOG.md` and a frozen `versions/v1.md` in [`.claude/skills/`](../../.claude/skills/). Usage: the HW5 session logs, and the `/review-pr` reviews posted on #21, #22, #27, #29, #39, #40, #41 and #43                                                                                                                   |
| Hooks                                   | [`.claude/settings.json`](../../.claude/settings.json): `PreToolUse` (`protect-files`, `guard-bash`), `PostToolUse` (`format-and-lint`), `Stop` (`verify-on-stop`). Tested in `tests/unit/claude-hooks.test.ts`; live check in [`2026-12-07-p3-hooks-live-check.md`](../session-logs/2026-12-07-p3-hooks-live-check.md)                                                                      |
| MCP                                     | [`.mcp.json`](../../.mcp.json) (Playwright MCP), [setup and usage](../hw5/mcp-playwright.md), PR #15                                                                                                                                                                                                                                                                                         |
| Agents                                  | Sub-agents `clear-reviewer` and `security-reviewer` in [`.claude/agents/`](../../.claude/agents/), run by `/review-pr`. The Agent SDK assistant in the app: #50 → PR #51                                                                                                                                                                                                                     |
| Parallel development                    | One git worktree per issue (see `CLAUDE.md`, "Parallel work"). For example #19 and #20 (PRs #21, #22) were built side by side on Dec 7, and #48 and #50 (PRs #49, #51) on Dec 11                                                                                                                                                                                                             |
| Writer/reviewer, C.L.E.A.R., disclosure | Automated `/review-pr` C.L.E.A.R. reviews from a fresh session on #21, #22, #27, #29, #39, #40, #41 and #43; partner C.L.E.A.R. reviews on #21, #22, #27, #29, #31, #39, #40, #41, #43, #47, #49, #51 and #53; a CI AI review on every PR since #22. The AI-disclosure block comes from [`.github/pull_request_template.md`](../../.github/pull_request_template.md) and is in the PR bodies |

## 3. Testing and TDD

| Requirement                | Evidence                                                                                                                                                                                                                                                                               |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Strict TDD for 3+ features | `test(...): red —` commits land before `feat(...): green —` commits on `main`: the status machine (#2), quota and duplicate guard (#3), policies (#9), AI output (#10), auth (#26), candidate requests (#28) and more. Try `git log --oneline origin/main \| grep -E "red —\|green —"` |
| Unit and integration tests | Vitest next to the code in `src/**`; DB-backed tests in `tests/integration/` (`npm run test:integration`, run in CI's E2E job)                                                                                                                                                         |
| E2E                        | Playwright specs in `tests/e2e/`, run in CI against a production build and a real Postgres                                                                                                                                                                                             |
| 70%+ coverage              | The "Unit tests & coverage" check fails below 70% on `src/lib/**`                                                                                                                                                                                                                      |

## 4. CI/CD and security

| Requirement    | Evidence                                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- |
| The pipeline   | [`README.md`](../../README.md#cicd-pipeline): the stage table and diagram; workflows in `.github/workflows/`               |
| Security gates | [`README.md`](../../README.md#security-gates) and [`docs/process/definition-of-done.md`](../process/definition-of-done.md) |
| OWASP Top 10   | The "Security" section of [`CLAUDE.md`](../../CLAUDE.md)                                                                   |

## 5. Pair process

| Requirement                     | Evidence                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| Sprints with planning and retro | [`docs/sprints/`](../sprints/) (Sprint 2 retro and Sprint 3 plan in PR #47)                 |
| Issues with acceptance criteria | Every feature issue has an "Acceptance criteria" section, for example #26, #28, #48 and #50 |
| Branch per issue, PR reviews    | `feature/<n>-<slug>` branches; `main` needs one approving review and seven passing checks   |
| Async standups                  | Sprint 2: issue #24. Sprint 3: issue #42                                                    |

## 6. Bonus

| Bonus                         | Evidence                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mutation testing with Stryker | #30 → PR #31: `npm run test:mutation`, gate 95%, score 100% on `src/lib/**`; the "Mutation testing" check                                                                                                                                                                                                     |
| Agent SDK feature             | #50 → PR #51: the AI referral assistant, see the architecture doc's "AI referral assistant" section. It runs on the Agent SDK with an Anthropic key or a local Claude Code sign-in (`ASSISTANT_LOCAL_LOGIN=1`); the live site has neither, so there the same panel runs on Google's Gemini API (#68 → PR #69) |
| Property-based testing        | #56 → PR #57: 15 `fast-check` properties on the `callbackUrl` filter, the sign-in limit, the quota, name matching and the status machine. They found two bugs in `main`, each fixed red → green: a `callbackUrl` crash, and a capital `ẞ` that didn't match `ß` in company names                              |
