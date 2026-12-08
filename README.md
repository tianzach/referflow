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

Every PR and every push to `main` runs [`ci.yml`](.github/workflows/ci.yml) and
[`codeql.yml`](.github/workflows/codeql.yml). Each PR also gets one AI review from
[`ai-review.yml`](.github/workflows/ai-review.yml). The production job runs only on `main`,
after quality, tests, E2E, audit and Gitleaks. CodeQL and the AI review gate merges through
branch protection rather than through `needs`. Vercel's own Git auto-deploys are off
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
| 7     | AI review (Claude)          | PR opened / reopened / ready | `ANTHROPIC_API_KEY` (repository)                                                     |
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
3. **Dependency scanning:** `npm audit --audit-level=high --omit=dev`. Dependabot keeps the
   SHA-pinned actions current.
4. **SAST:** CodeQL `security-extended`, plus the read-only `security-reviewer` sub-agent that
   `/review-pr` runs (from #19).
5. **Definition of Done:** security acceptance criteria in
   [`docs/process/definition-of-done.md`](docs/process/definition-of-done.md), mirrored in the PR
   template.
6. **OWASP Top 10:** mapped to project rules in [`CLAUDE.md`](CLAUDE.md#security-owasp-top-10-awareness).

Secrets are only passed to the steps that use them, never to `npm ci`, and the AI-review model
holds no GitHub write tool: it writes `ai-review.md`, and a workflow step posts it.

### One-time deploy setup

1. **Databases.** Create two Postgres databases on [Neon](https://neon.tech) (or via the Vercel
   Marketplace): production, plus a separate **preview** database seeded only with demo data.
   Don't use a branch of production, because PR code runs against preview data. Every PR's
   unmerged migrations land in the preview database, so reset it if a PR changes a migration
   it already applied.
2. **Vercel project.** Run `npx vercel@68.7.0 login`, then `npx vercel@68.7.0 link` in the repo
   root. This writes `.vercel/project.json` (git-ignored) with `orgId` and `projectId`. In the
   project's Environment Variables, set `DATABASE_URL` (the pooled URL, per environment),
   `AUTH_SECRET` (`npx auth secret`) and `ANTHROPIC_API_KEY`.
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
   gh secret set ANTHROPIC_API_KEY             # repository secret, for the AI review
   ```

   A Vercel token is account-wide, so the preview job's token could also deploy to production.
   Scoping the database URLs per environment is what keeps production data out of PR runs.

4. **Branch protection.** Protect `main` and require every check above by its job name.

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
