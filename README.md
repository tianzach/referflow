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
cp .env.example .env          # local Postgres, then set AUTH_SECRET and DEMO_PASSWORD
docker compose up -d          # Postgres 17
npm run db:migrate
npm run db:seed               # demo candidate + demo referrer
npm run dev                   # http://localhost:3000
```

`npm run build` and the E2E tests need `DATABASE_URL`, `AUTH_SECRET` and `DEMO_PASSWORD` in the
environment; a deployment also needs them in its Vercel project settings. The sign-in page has
"Try as a candidate / referrer" buttons that sign in as the seeded demo accounts.

| Command                                         | What it does                                      |
| ----------------------------------------------- | ------------------------------------------------- |
| `npm run lint && npm run typecheck && npm test` | Gates required before any task is done            |
| `npm run test:coverage`                         | Vitest with a 70% coverage gate on `src/lib/**`   |
| `npm run test:mutation`                         | Stryker mutation score on `src/lib/**`, gate 95%  |
| `npm run test:e2e`                              | Playwright E2E against a production build (:3100) |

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
