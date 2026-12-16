# ReferFlow

A referral and interview collaboration hub. **Candidates** submit structured referral requests
(company, role, job description, resume link) and track each one through
`Pending → Approved → Referred → Interviewing → Offer / Closed`. **Referrers** set the companies they
cover and a monthly quota, work a review queue, and leave private notes plus feedback the candidate
can see.

**Live:** https://referflow-mu.vercel.app. On the sign-in page, "Try as a candidate" and "Try as a
referrer" sign in as the shared demo accounts, so no sign-up is needed.

- Product scope: [`docs/PRD.md`](docs/PRD.md)
- Architecture and domain model: [`docs/architecture.md`](docs/architecture.md)
- Conventions for Claude Code and humans: [`CLAUDE.md`](CLAUDE.md)

```mermaid
flowchart LR
  C[Candidate] --> N[Next.js 16 App Router]
  R[Referrer] --> N
  N --> P[Policy layer<br/>src/lib/auth]
  N --> D[Domain layer<br/>src/lib/referrals, src/lib/assistant]
  N --> DB[(PostgreSQL 17<br/>Prisma 7)]
  N --> AI[AI assistant<br/>Claude Agent SDK or Gemini API]
```

## Run it

Requires Node 24 (`.nvmrc`) and Docker.

```bash
npm ci
cp .env.example .env          # local Postgres, then set AUTH_SECRET and DEMO_PASSWORD
docker compose up -d          # Postgres 17
npm run db:migrate
npm run db:seed               # demo candidate + demo referrer
npm run dev                   # http://localhost:3000
```

`npm run build` and the E2E tests need `DATABASE_URL`, `AUTH_SECRET` and `DEMO_PASSWORD` in the
environment; a deployment also needs them in its Vercel project settings. The sign-in page has
"Try as a candidate / referrer" buttons that sign in as the seeded demo accounts.

**AI referral assistant** (Claude Agent SDK, [#50](https://github.com/tianzach/referflow/issues/50)):
on the new-request page a candidate pastes their background and gets a match score, strengths,
gaps, a referral note and an interview prep checklist. It runs on the Claude Agent SDK when
`ANTHROPIC_API_KEY` is set, or locally with your own Claude Code sign-in:
`ASSISTANT_LOCAL_LOGIN=1 npm run dev`. With only `GEMINI_API_KEY` set, as on the production site,
it runs on Google's Gemini API instead ([#68](https://github.com/tianzach/referflow/issues/68)).
With none of them, the panel says it is off. Design and safeguards:
[`docs/architecture.md`](docs/architecture.md#ai-referral-assistant-issue-50).

![The AI referral assistant on the new-request page](docs/screenshots/ai-assistant.png)

| Command                                         | What it does                                      |
| ----------------------------------------------- | ------------------------------------------------- |
| `npm run lint && npm run typecheck && npm test` | Gates required before any task is done            |
| `npm run test:coverage`                         | Vitest with a 70% coverage gate on `src/lib/**`   |
| `npm run test:mutation`                         | Stryker mutation score on `src/lib/**`, gate 95%  |
| `npm run test:e2e`                              | Playwright E2E against a production build (:3100) |

## CI/CD pipeline

Every PR and every push to `main` runs [`ci.yml`](.github/workflows/ci.yml) and
[`codeql.yml`](.github/workflows/codeql.yml). Each PR also gets one AI review from
[`ai-review.yml`](.github/workflows/ai-review.yml). The production job runs only on `main`,
after quality, tests, E2E, audit and Gitleaks. CodeQL gates merges through branch protection
rather than through `needs`; the AI review is advisory (see step 4 of the deploy setup). Vercel's
own Git auto-deploys are off
([`vercel.json`](vercel.json)), so CI is the only path to production.

```mermaid
flowchart LR
  Q[Lint, format<br/>& typecheck] --> T[Unit tests<br/>& coverage]
  Q --> E[E2E<br/>Playwright]
  A[npm audit]
  S[Gitleaks]
  C[CodeQL SAST]
  R[AI review<br/>Claude]
  T --> P[Preview deploy<br/>PRs]
  E --> P
  T --> D[Production deploy<br/>main only]
  E --> D
  A --> D
  S --> D
```

| Stage | Job                         | Runs on                      | Secrets (where)                                                                      |
| ----- | --------------------------- | ---------------------------- | ------------------------------------------------------------------------------------ |
| 1     | Lint, format & typecheck    | PR, main                     | none                                                                                 |
| 2     | Unit tests & coverage (70%) | PR, main                     | none                                                                                 |
| 3     | E2E (Playwright)            | PR, main                     | none                                                                                 |
| 4     | Dependency audit            | PR, main                     | none                                                                                 |
| 5     | Secrets scan (Gitleaks)     | PR, main                     | none                                                                                 |
| 6     | SAST (CodeQL)               | PR, main, weekly             | none                                                                                 |
| 7     | AI review (Claude)          | PR opened / reopened / ready | `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` (repository)                        |
| 8     | Preview deploy (Vercel)     | PR, after 1–3                | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `DATABASE_URL` (`preview` env) |
| 9     | Production deploy (Vercel)  | push to main, after 1–5      | the same four names in the `production` env, which only `main` can deploy to         |

The deploy jobs build first, then run `prisma migrate deploy`, then deploy the prebuilt output,
so a failed build never leaves the database ahead of the code. They pass with a warning while
an environment has none of its secrets, and fail if it has only some of them. Check the run
summary before trusting a green tick.

### Security gates

1. **Pre-commit secrets detection:** [`.githooks/pre-commit`](.githooks/pre-commit) runs Gitleaks
   (8.19+) on staged changes. `npm install` enables it (`core.hooksPath`), and a missing
   `gitleaks` blocks the commit (`brew install gitleaks`).
2. **Secrets in CI:** a pinned, checksum-verified Gitleaks scans the full history on every run.
3. **Dependency scanning:** `npm audit --audit-level=high --omit=dev`. Every action is pinned
   to a commit SHA (a test enforces it), and Dependabot keeps the pins current.
4. **SAST:** CodeQL `security-extended`, plus the read-only `security-reviewer` sub-agent that
   `/review-pr` runs (from #19).
5. **Definition of Done:** security acceptance criteria in
   [`docs/process/definition-of-done.md`](docs/process/definition-of-done.md), mirrored in the PR
   template.
6. **OWASP Top 10:** mapped to project rules in [`CLAUDE.md`](CLAUDE.md#security-owasp-top-10-awareness).

Secrets are only passed to the steps that use them, never to `npm ci`, and the AI-review model
holds no GitHub write tool: it writes `ai-review.md`, and a workflow step posts it (one comment
per PR, updated on a rerun). The model runs in the default permission mode with only user-level
settings, so its `--allowedTools` list is the whole boundary: no auto-mode approvals and none of
the repo's own allow rules. That comment is model output posted as-is, so a prompt injection in
a diff could at worst make it say something misleading. It can't approve, merge or push.

### One-time deploy setup

1. **Databases.** Create two Postgres databases on [Neon](https://neon.tech) (or via the Vercel
   Marketplace): production, plus a separate **preview** database seeded only with demo data.
   Don't use a branch of production, because PR code runs against preview data. Every PR's
   unmerged migrations land in the preview database, so reset it if a PR changes a migration
   it already applied.
2. **Vercel project.** Run `npx vercel@68.7.0 login`, then `npx vercel@68.7.0 link` in the repo
   root. This writes `.vercel/project.json` (git-ignored) with `orgId` and `projectId`. Set the
   project's framework to Next.js and its Node.js version to 24.x (a project created before its
   first link starts as "Other"). In its Environment Variables, set `DATABASE_URL` (the pooled
   URL, per environment) and `AUTH_SECRET` (`npx auth secret`), both as **sensitive**.
   `vercel pull` then writes placeholders instead of the values, which is enough for the CI
   build: it only checks that the variables are set, and the running app gets the real values.
   Don't run `vercel deploy` by hand first: a project's first deployment always becomes its
   production deployment.
3. **GitHub environments.** `production` accepts deployments from `main` only (Settings →
   Environments). Then set the four deploy secrets in each environment. For `DATABASE_URL`, use
   the direct (non-pooled) URL, which migrations need:

   ```bash
   for env in preview production; do
     gh secret set VERCEL_TOKEN --env "$env"
     gh secret set VERCEL_ORG_ID --env "$env"
     gh secret set VERCEL_PROJECT_ID --env "$env"
     gh secret set DATABASE_URL --env "$env"   # the URL of that environment's database
   done
   gh secret set CLAUDE_CODE_OAUTH_TOKEN       # repository secret, for the AI review
   ```

   The AI review accepts a Claude subscription token (from `claude setup-token`, billed to the
   subscription) or, instead, an `ANTHROPIC_API_KEY` repository secret (billed per token).

   **Accepted risk: one Vercel token for both jobs.** A token covers its whole scope (a team or
   the full account), so PR code that runs in the preview job could use it to deploy to
   production. What limits this:
   - only collaborators' same-repo PRs get the preview secrets (a fork's PR gets none);
   - the production database URL is only in the `production` environment, which runs from
     `main`;
   - every Vercel variable is sensitive, so the token can't read production values back.

   Separate tokens would need a second Vercel team, which a two-person course project doesn't
   justify.

4. **Branch protection.** Protect `main` with one approval and require these checks: `Lint,
format & typecheck`, `Unit tests & coverage`, `E2E (Playwright)`, `Dependency audit (npm
audit)`, `Secrets scan (Gitleaks)`, `SAST (CodeQL)` and `CodeQL` (the code-scanning result).
   The AI review stays advisory: it runs only when a PR is opened, reopened or marked ready, so a
   later push has no AI-review check, and a required one would never report.

## Claude Code setup in this repo

| Piece              | Where                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------ |
| Project memory     | [`CLAUDE.md`](CLAUDE.md), which imports the PRD, the architecture and `AGENTS.md`          |
| Permissions        | [`.claude/settings.json`](.claude/settings.json): allow / ask / deny lists                 |
| Skill `/tdd-issue` | [`.claude/skills/tdd-issue/`](.claude/skills/tdd-issue/): issue → strict TDD → PR, v1 → v2 |
| MCP server         | [`.mcp.json`](.mcp.json): Playwright MCP ([setup](docs/hw5/mcp-playwright.md))             |
| Session logs       | [`docs/session-logs/`](docs/session-logs/), rendered by `scripts/render-session-log.py`    |

## Course deliverables (CS6983)

- **HW4, Claude Code workflow and TDD:** [`docs/hw4/README.md`](docs/hw4/README.md)
- **HW5, custom skill and MCP integration:** [`docs/hw5/README.md`](docs/hw5/README.md), with the
  retrospective in [`docs/hw5/retrospective.md`](docs/hw5/retrospective.md)
- **Project 3:** [`docs/p3/README.md`](docs/p3/README.md) maps each checklist item to its evidence.
  The video and blog links are in [`docs/p3/showcase.md`](docs/p3/showcase.md), and the sprint
  plans, retros and standups in [`docs/sprints/`](docs/sprints/README.md).
