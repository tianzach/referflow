# ReferFlow Architecture

## Overview

```mermaid
flowchart LR
  C[Candidate browser] -->|Server Actions / RSC| N[Next.js 16 App Router]
  R[Referrer browser] -->|Server Actions / RSC| N
  N --> A[Auth.js session]
  N --> P[Policy layer src/lib/auth]
  N --> D[Domain layer src/lib/referrals]
  N --> DB[(PostgreSQL via Prisma 7)]
  N --> AI[Claude Agent SDK assistant]
```

Request flow for any mutation: **authenticate → validate input (Zod) → authorize (policy) → domain
rule (pure function) → persist in a Prisma transaction → revalidate the affected route**.

## Layers

| Layer   | Location                                     | Depends on         | Tested with        |
| ------- | -------------------------------------------- | ------------------ | ------------------ |
| UI      | `src/app/**`, `src/components`               | actions, policy    | Playwright         |
| Actions | `src/app/**/actions.ts`                      | policy, domain, db | Vitest integration |
| Policy  | `src/lib/auth/`                              | domain (pure only) | Vitest unit (TDD)  |
| Domain  | `src/lib/referrals/`, `src/lib/assistant/`   | nothing (pure)     | Vitest unit (TDD)  |
| Data    | `prisma/schema.prisma`, `src/lib/db.ts`      | Prisma Client      | Vitest integration |
| Wiring  | `src/auth.ts`, `src/proxy.ts`, `src/server/` | policy, domain, db | Playwright E2E     |

Policy functions reuse `partyOf` from `src/lib/referrals/parties.ts`, the same owner /
assigned-referrer rule the status machine uses. Domain code never imports from `src/lib/auth/`.

## Domain model

- **User** — `role` is `CANDIDATE` or `REFERRER` (one role per account), chosen at sign-up, and a
  bcrypt `passwordHash`. Auth.js `Account` and `Session` hang off it, unused until an OAuth
  provider is added: sessions are JWT cookies.
- **SignInAttempt** — one row per failed sign-in (`email`, `createdAt`), so the rate limit holds
  across serverless instances. Cleared for an email when it signs in.
- **ReferrerProfile** — 1:1 with a referrer user: `companies` they can refer to, `monthlyQuota`,
  `acceptingRequests`.
- **ReferralRequest** — candidate → referrer for one `company` + `roleTitle`, with `jobDescription`,
  `jobUrl`, `resumeUrl`, optional `candidateNote`, and the current `status`.
- **StatusChange** — append-only audit row for every transition (`from`, `to`, `actorId`, `reason`).
  The candidate's request page shows every `reason`, so referrer forms that ask for one (decline,
  close) must say it is visible to the candidate. Private thoughts belong in `PrivateNote`.
- **PrivateNote** — referrer-only note on a request. Never returned to a candidate.
- **InterviewFeedback** — referrer-written, candidate-visible feedback per interview round.

## Authentication (issue #26)

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as src/proxy.ts
  participant S as Page / server action
  participant A as Auth.js Credentials
  participant DB as PostgreSQL
  B->>P: GET /candidate (session cookie)
  P->>P: getToken() → routeAccess(path, role)
  P-->>B: redirect to /sign-in?callbackUrl=… or own home
  P->>S: allowed
  S->>S: requireUser(role) re-checks on the server
  B->>S: sign-in form (server action)
  S->>A: signIn("credentials")
  A->>DB: failed attempts in the last 15 min
  A->>DB: user by email, bcrypt.compare
  A-->>S: user {id, role, name} or one generic error
  S-->>B: JWT cookie, redirect to safeCallbackUrl or home
```

- Pure rules, unit-tested in `src/lib/auth/`: `parseSignUp` (AC1), `verifyCredentials` (AC2, a
  hash comparison even for unknown emails), `checkSignInRate` (AC3) and `routeAccess` /
  `safeCallbackUrl` (AC4, same-site paths only).
- `attemptSignIn` (`src/lib/auth/sign-in.ts`) logs each attempt before the password check, so
  attempts that arrive together count each other and at most 5 reach bcrypt. Sign-up clears the
  email's log in the same transaction that creates the user.
- The proxy only reads the cookie. Sessions last 7 days from sign-in; page requests don't extend
  them (Auth.js's `GET /api/auth/session` would, but the app never calls it). A copied JWT stays
  valid until it expires: the accepted cost of JWT sessions.
- Demo accounts (`npm run db:seed`, password in `DEMO_PASSWORD`) are signed in by a server action,
  so the password never reaches the browser. They skip the rate limit: the demo buttons already
  let anyone in, and counting failures would let anyone lock them.
- Test and real accounts never reach each other (#48). An account on a domain reserved for testing
  (`example.com/.net/.org`, `.test`, `.example`, `.invalid`, `.localhost`) only sees and reaches
  referrers on such domains, and a real account only real ones. The demo accounts and every test
  fixture use `example.com`, so a real candidate's resume link never lands in the shared demo
  referrer's queue, and text anyone can put on the demo profile never reaches a real candidate.
  `canReach` (`src/lib/referrals/sandbox.ts`) is the rule; `submitRequest` enforces it.
  Accepted risk: everyone who presses "Try as a referrer" is the same user, so they share the demo
  referrer's queue, private notes, feedback and quota. Only test data can reach that account, and
  `npm run db:seed` resets its profile.
- Sign-up says when an email is already registered. Without email verification a sign-up form
  can't hide that, because a new address succeeds; the sign-in form never reveals it.

## Request status lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> APPROVED: referrer approves
  PENDING --> DECLINED: referrer declines (reason required)
  APPROVED --> REFERRED: referrer submits referral
  REFERRED --> INTERVIEWING: candidate gets interview
  INTERVIEWING --> OFFER: offer received
  PENDING --> CLOSED: candidate withdraws
  APPROVED --> CLOSED: candidate withdraws / referrer closes
  REFERRED --> CLOSED: rejected or no response
  INTERVIEWING --> CLOSED: rejected after interviews
  DECLINED --> [*]
  OFFER --> [*]
  CLOSED --> [*]
```

`DECLINED`, `OFFER` and `CLOSED` are terminal. The transition table lives in
`src/lib/referrals/status-machine.ts` and is the only place these rules are encoded.

## Quota rule

A referral counts against a referrer's monthly quota when it reaches `REFERRED` in that calendar
month (UTC). Approving is allowed only while `referredThisMonth + approvedNotYetReferred <
monthlyQuota`, so a referrer can't over-commit. A candidate can't open a second active request to
the same referrer for the same company + role (active = not terminal).

## AI referral assistant (issue #50)

```mermaid
sequenceDiagram
  participant B as Candidate browser
  participant A as analyzeWithAssistantAction
  participant S as analyzeForCandidate
  participant DB as PostgreSQL
  participant G as runAssistantAgent (Agent SDK)
  B->>A: job description + pasted background
  A->>A: requireUser(CANDIDATE)
  A->>S: untrusted input
  S->>S: canUseAssistant → assistantMode → parseAssistantInput
  S->>DB: advisory lock, count runs in the last hour, log this run
  Note over S,G: runAssistantModel picks the runner by mode, gemini → runGeminiAssistant (issue 68)
  S->>G: fixed system prompt + tagged user blocks
  G->>G: query(): no tools, no settings, temp cwd, JSON schema, 60 s, $0.50
  G-->>S: structured output (or an error code)
  S->>S: parseAssistantOutput (Zod)
  S-->>B: validated analysis rendered as text, or a message
```

- **Where it runs:** the candidate's new-request page. The candidate pastes a background and the
  assistant reads the job description from the form. "Use as my note" copies the blurb into the
  note field. Nothing is sent to the referrer until the candidate sends the request.
- **Credentials:** `assistantMode` is `api_key` with `ANTHROPIC_API_KEY`, `local_login` with
  `ASSISTANT_LOCAL_LOGIN=1` outside production (the developer's own Claude Code sign-in, for
  development and the demo video), `gemini` with `GEMINI_API_KEY` when neither applies (#68), and
  `off` otherwise. Production has only a Gemini key: a claude.ai plan can't serve other people
  (the Agent SDK docs forbid offering claude.ai login or rate limits in products), and we don't
  pay for an Anthropic key. With the assistant off, no model client is imported at all.
- **Gemini (#68):** `runGeminiAssistant` posts the same system prompt, tagged user message and
  output JSON Schema to the Gemini REST API's `generateContent` (no SDK dependency), with no tools
  and the key in the `x-goog-api-key` header. It tries `gemini-3.5-flash-lite`, then
  `gemini-3.5-flash`, while a model answers 429 or 5xx or can't be reached, all within the same
  60 s limit; any other status, a finish other than `STOP` or an empty answer returns
  `AGENT_FAILED`. The answer goes through the same `parseAssistantOutput`, and the panel says
  "Written by Gemini". Google may use what is sent with an unpaid Gemini key to improve its
  products, so the graders' notes ask people not to paste personal information.
- **Untrusted input and output:** the job description and background go only into the user
  message, inside `<job_description>` / `<candidate_background>` tags, with tag lookalikes
  neutralized. The agent has no tools, loads no settings or `CLAUDE.md`, runs in an empty
  temporary directory and gets an env with none of the app's secrets, so an injected instruction
  has nothing to act with. Its answer must pass `parseAssistantOutput` and is rendered as text.
  Resume and job links are never sent, so nothing is fetched (A10).
- **Cost:** 5 runs per candidate per hour (`ASSISTANT_RUN_LIMIT`, enforced with `AssistantRun`
  under a per-candidate advisory lock, so parallel runs count each other), `maxTurns` 3,
  `maxBudgetUsd` 0.50 and a 60-second abort per run (Gemini: at most one request per model tried,
  `maxOutputTokens` 8192, the same 60 s). `AssistantRun` stores only who ran it and when.
- **Logs:** error codes and field paths only, and for Gemini the model, HTTP status or finish
  reason. SDK errors and Gemini replies can quote model or user text, so they are not logged.

## Key decisions

| Decision                                  | Why                                                                                    |
| ----------------------------------------- | -------------------------------------------------------------------------------------- |
| Pure domain functions, thin actions       | Business rules are TDD-able without a DB or Next runtime                               |
| One role per user                         | Matches the PRD; simplifies policy checks; can add multi-role later                    |
| Separate PrivateNote / InterviewFeedback  | A visibility flag is one bug away from leaking private notes                           |
| Append-only StatusChange                  | Candidates get a timeline; audit trail for disputes (OWASP A09)                        |
| Prisma 7 client generated into `src/`     | Prisma 7 default; keeps generated types next to the app code                           |
| Server Actions over a separate REST API   | One deployable, colocated auth checks; route handlers only for AI streaming            |
| JWT sessions, read-only proxy             | Credentials needs JWTs; a proxy that sets cookies can undo sign-out on a late response |
| Agent SDK with no tools for the assistant | The task needs no tools, and a prompt injection can't act without them                 |
