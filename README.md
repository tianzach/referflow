# ReferFlow

A referral and interview collaboration hub. **Candidates** submit structured referral requests
(company, role, job description, resume link) and track each one through
`Pending → Approved → Referred → Interviewing → Offer / Closed`. **Referrers** set the companies they
cover and a monthly quota, work a review queue, and leave private notes plus feedback the candidate
can see.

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
  N --> AI[Claude Agent SDK]
```

## Run it

Requires Node 24 (`.nvmrc`) and Docker.

```bash
npm ci
cp .env.example .env          # local Postgres credentials
docker compose up -d          # Postgres 17
npm run db:migrate
npm run dev                   # http://localhost:3000
```

| Command                                         | What it does                                      |
| ----------------------------------------------- | ------------------------------------------------- |
| `npm run lint && npm run typecheck && npm test` | Gates required before any task is done            |
| `npm run test:coverage`                         | Vitest with a 70% coverage gate on `src/lib/**`   |
| `npm run test:e2e`                              | Playwright E2E against a production build (:3100) |

## CI/CD pipeline

Every PR and every push to `main` runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml) and
[`codeql.yml`](.github/workflows/codeql.yml). Production deploys only happen from `main`, after
every gate has passed. Vercel's own Git auto-deploys are off ([`vercel.json`](vercel.json)).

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

| Stage | Job                         | Runs on        | Needs secret                                                                 |
| ----- | --------------------------- | -------------- | ---------------------------------------------------------------------------- |
| 1     | Lint, format & typecheck    | PR, main       | none                                                                         |
| 2     | Unit tests & coverage (70%) | PR, main       | none                                                                         |
| 3     | E2E (Playwright)            | PR, main       | none                                                                         |
| 4     | Dependency audit            | PR, main       | none                                                                         |
| 5     | Secrets scan (Gitleaks)     | PR, main       | none                                                                         |
| 6     | SAST (CodeQL)               | PR, main, cron | none                                                                         |
| 7     | AI review (Claude)          | PR             | `ANTHROPIC_API_KEY`                                                          |
| 8     | Preview deploy (Vercel)     | PR             | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `PREVIEW_DATABASE_URL` |
| 9     | Production deploy (Vercel)  | push to main   | the Vercel secrets above, plus `PRODUCTION_DATABASE_URL`                     |

A job whose secret is missing passes with a warning instead of failing. Check the run summary
before relying on a green tick.

### Security gates

1. **Pre-commit secrets detection:** [`.githooks/pre-commit`](.githooks/pre-commit) runs Gitleaks on
   staged changes. `npm install` enables it (`core.hooksPath`), and a missing `gitleaks` blocks
   the commit (`brew install gitleaks`).
2. **Secrets in CI:** Gitleaks scans the full history on every run.
3. **Dependency scanning:** `npm audit --audit-level=high --omit=dev`.
4. **SAST:** CodeQL `security-extended`, plus the read-only `security-reviewer` sub-agent that
   `/review-pr` runs on every PR.
5. **Definition of Done:** security acceptance criteria in
   [`docs/process/definition-of-done.md`](docs/process/definition-of-done.md), mirrored in the PR
   template.
6. **OWASP Top 10:** mapped to project rules in [`CLAUDE.md`](CLAUDE.md#security-owasp-top-10-awareness).

### One-time deploy setup

1. Create a Postgres database on [Neon](https://neon.tech) (or through the Vercel Marketplace).
   Use the main branch for production and a `preview` branch for previews.
2. `npx vercel@68 login`, then `npx vercel@68 link` in the repo root. This writes
   `.vercel/project.json` (git-ignored) with `orgId` and `projectId`.
3. In the Vercel project's Environment Variables, set `DATABASE_URL` (the pooled URL for
   Production and Preview), `AUTH_SECRET` (`npx auth secret`) and `ANTHROPIC_API_KEY`.
4. Create a Vercel access token, then add the GitHub secrets. The database secrets are the
   direct, non-pooled URLs, which migrations need:
   `gh secret set VERCEL_TOKEN`, `gh secret set VERCEL_ORG_ID`, `gh secret set VERCEL_PROJECT_ID`,
   `gh secret set PREVIEW_DATABASE_URL`, `gh secret set PRODUCTION_DATABASE_URL`,
   `gh secret set ANTHROPIC_API_KEY`.
5. In Settings → Branches, protect `main` and require the CI checks above.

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
