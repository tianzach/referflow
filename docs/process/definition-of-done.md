# Definition of Done

A ReferFlow issue is done when **every** box below is ticked on its PR. The PR template repeats
the checklist so the reviewer can tick it. Anything not ticked is called out in the PR with the
reason.

## Functional

- [ ] Every acceptance criterion in the issue is implemented and named in the PR.
- [ ] Domain and policy logic (`src/lib/**`) was built with strict TDD: a `test(<scope>): red`
      commit before each `feat(<scope>): green`, with one `describe` per AC.
- [ ] Unit tests and, for anything touching the database, an integration test in
      `tests/integration/`. User-facing flows have a Playwright spec in `tests/e2e/`.
- [ ] Coverage on `src/lib/**` stays at or above 70%.
- [ ] `npm run lint && npm run typecheck && npm test` pass locally, and every CI job is green.
- [ ] Docs updated where behaviour changed (README, `docs/architecture.md`, `CLAUDE.md`).

## Security acceptance criteria

These apply to every PR. A reviewer who cannot tick one requests changes.

- [ ] **Access control (A01):** every new read and write authenticates and calls a policy
      function in `src/lib/auth/`. A candidate can only reach their own requests, and a referrer
      only the requests addressed to them. A test covers the denied case.
- [ ] **Private notes:** no candidate-facing query, serializer or response can include
      `PrivateNote`.
- [ ] **Input validation (A03/A04):** all user input, route-handler bodies and AI model output
      are parsed with Zod before use. URLs are http(s) only.
- [ ] **Business rules on the server (A04):** quota, duplicate-request and status-transition rules
      are enforced in the server action inside the write transaction, and every status change
      writes a `StatusChange` row (A09).
- [ ] **Injection and XSS (A03):** no `$queryRawUnsafe`/`$executeRawUnsafe` and no
      `dangerouslySetInnerHTML`. User text is rendered as text.
- [ ] **SSRF (A10):** the server never fetches a user-supplied URL without an allowlist (the
      CLAUDE.md rule). Today nothing needs to, so no such fetch exists.
- [ ] **Secrets (A02/A05):** no secrets in code, logs or `NEXT_PUBLIC_` variables. Gitleaks
      (pre-commit and CI) is green.
- [ ] **Dependencies (A06/A08):** `npm audit` is green, and any new dependency is justified in the PR.
- [ ] **Security review:** `/review-pr` (with `security-reviewer`) was run from a fresh session
      and its verified findings are resolved. CodeQL has no new alerts.

## Process

- [ ] The branch is named after the issue (`feature/<n>-<slug>` / `fix/<n>-<slug>`), and the PR
      says `Closes #<n>`.
- [ ] The AI-disclosure block is filled in (% AI-generated, tool and model, human review applied).
- [ ] An automated C.L.E.A.R. review and a C.L.E.A.R. review from the partner are on the PR.
- [ ] The PR is merged with a merge commit (never squash), so the red/green history survives.
