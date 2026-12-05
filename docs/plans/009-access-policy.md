# Plan 009 — Access policy functions (issue #9)

Central authorization for requests, interview feedback, private notes, referrer profiles and request
submission (CLAUDE.md decision 2, OWASP A01). Pure functions in `src/lib/auth/policy.ts`, strict
TDD via `/tdd-issue 9`.

## Acceptance criteria (from the issue)

- AC1: `canViewRequest(user, request)` allows the owning candidate and the assigned referrer; anyone
  else gets `FORBIDDEN`.
- AC2: role and id must both match (id = `candidateId` with role `REFERRER`, or the reverse, is
  denied).
- AC3: `canReadFeedback(user, request)` follows the AC1 rule.
- AC4: `canWriteFeedback(user, request)` allows only the assigned referrer, and only in `REFERRED`,
  `INTERVIEWING`, `OFFER` or `CLOSED`; before that `NOT_REFERRED_YET`; other users `FORBIDDEN`.
- AC5: `canReadPrivateNote(user, note)` allows only the author; `canWritePrivateNote(user, request)`
  allows only the assigned referrer.
- AC6: `canEditReferrerProfile(user, profile)` allows only the referrer the profile belongs to.
- AC7: `canSubmitRequest(user)` allows only `CANDIDATE`s.

Definition of done: red → green → refactor in `git log`; no Prisma Client / Next / Auth.js imports
in `policy.ts`; enum values from `@/generated/prisma/enums`; owner / assigned-referrer logic shared
with `status-machine.ts`, not duplicated; 100% line coverage on `policy.ts`.

## Explore findings

- `src/lib/auth/` doesn't exist yet. `policy.ts` and `policy.test.ts` are new.
- `src/lib/referrals/status-machine.ts` has a private `partyOf(request, actor)` that returns
  `"owner"` (role `CANDIDATE` and id = `candidateId`), `"assignedReferrer"` (role `REFERRER` and
  id = `referrerId`) or `null`. That covers AC1 and AC2, so the policy must reuse it. It also
  exports `Actor = { id; role }`, which is the issue's session user.
- `src/lib/referrals/quota.ts` already exports `canSubmitRequest(candidateId, referrer, input,
existing)`, the quota / duplicate guard from #3. The issue names the new role check the same.
- Schema: `PrivateNote.authorId`, `ReferrerProfile.userId`, `ReferralRequest.{candidateId,
referrerId, status}`. `quota.ts` types its inputs as type-only `Pick<…Model, …>` from
  `@/generated/prisma/models`. That import is erased at compile time and isn't the Prisma Client.
- Test conventions (`status-machine.test.ts`, `quota.test.ts`): fixtures at the top, one
  `describe("ACn: …")` per AC, `it.each` tables, whole-result `toEqual` assertions.

## Approach

**Preparatory refactor.** Move `partyOf`, `Party` and `Actor` out of `status-machine.ts` into a new
pure module `src/lib/referrals/parties.ts` and export them. `status-machine.ts` imports them and
re-exports the `Actor` type so existing imports keep working. Behaviour doesn't change, and the 121
existing tests stay green. The policy layer then imports `partyOf` from `@/lib/referrals/parties`.
The dependency points from policy to the domain, as `docs/architecture.md` requires; domain code
never imports from `src/lib/auth`.

```ts
// src/lib/referrals/parties.ts
export type Actor = { id: string; role: Role };
export type RequestParties = { candidateId: string; referrerId: string };
export type Party = "owner" | "assignedReferrer";
export function partyOf(request: RequestParties, actor: Actor): Party | null;

// src/lib/auth/policy.ts
export type SessionUser = Actor;
export type PolicyError = "FORBIDDEN" | "NOT_REFERRED_YET";
export type PolicyResult<E extends PolicyError = "FORBIDDEN"> =
  { ok: true } | { ok: false; error: E };

canViewRequest(user, request: RequestParties): PolicyResult;
canReadFeedback(user, request: RequestParties): PolicyResult;
canWriteFeedback(user, request: RequestParties & { status: RequestStatus }):
  PolicyResult<"FORBIDDEN" | "NOT_REFERRED_YET">;
canReadPrivateNote(user, note: Pick<PrivateNoteModel, "authorId">): PolicyResult;
canWritePrivateNote(user, request: RequestParties): PolicyResult;
canEditReferrerProfile(user, profile: Pick<ReferrerProfileModel, "userId">): PolicyResult;
canSubmitRequest(user): PolicyResult;
```

## Ambiguities and how they're resolved

1. **Feedback after `CLOSED`.** A request can reach `CLOSED` from `PENDING` or `APPROVED` without
   ever being referred. The issue still lists `CLOSED` as a status that allows feedback, and the
   policy only sees the current status, not the history. I follow the issue literally:
   `REFERRED`, `INTERVIEWING`, `OFFER` and `CLOSED` allow feedback, and `PENDING`, `APPROVED` and
   `DECLINED` return `NOT_REFERRED_YET`. Flagged for the reviewer. Tightening it would need the
   `StatusChange` history, which is a follow-up.
2. **Error precedence in AC4.** A user who isn't the assigned referrer gets `FORBIDDEN` whatever the
   status, so a stranger never learns a request's stage (the A01 point from the PR #5 review). The
   assigned referrer then gets `NOT_REFERRED_YET` before the request is referred.
3. **AC2 for notes and profiles.** AC2 is about requests, but private notes are referrer-only. So
   `canReadPrivateNote` requires role `REFERRER` and `id === note.authorId`, and
   `canEditReferrerProfile` requires role `REFERRER` and `id === profile.userId`. A candidate whose
   id matches is still `FORBIDDEN`. ids are unique cuids, so this only matters if data is corrupt,
   but it keeps the rule the same everywhere.
4. **Writing a private note has no status restriction.** The issue only says "the assigned
   referrer", so notes can be written in any status, including terminal ones.
5. **Name clash with `quota.ts`.** Both modules export `canSubmitRequest` with different signatures.
   I use the issue's name. A Server Action that needs both checks aliases one import. Flagged for
   the reviewer, since renaming one of them is a separate change.
6. **No user.** Callers authenticate first (architecture request flow), so `user` isn't nullable.
   Unauthenticated access is handled by `proxy.ts` and the session check.

## Commit plan

| #   | Commit                                                                                          | Expected test result                        |
| --- | ----------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 0   | `docs(plan): access policy plan for #9`                                                         | —                                           |
| P   | `refactor(referrals): extract partyOf into parties.ts for the policy layer (#9)`                | 121 green                                   |
| C1  | `test(auth): red — canViewRequest allows only the owner and assigned referrer (#9)` (AC1 + AC2) | suite fails: `./policy` can't be resolved   |
|     | `feat(auth): green — canViewRequest via shared partyOf (#9)`                                    | green                                       |
| C2  | `test(auth): red — canReadFeedback follows the view rule (#9)` (AC3)                            | `canReadFeedback is not a function`         |
|     | `feat(auth): green — canReadFeedback (#9)`                                                      | green                                       |
| C3  | `test(auth): red — canWriteFeedback needs the assigned referrer and a referred request (#9)`    | `canWriteFeedback is not a function`        |
|     | `feat(auth): green — canWriteFeedback (#9)`                                                     | green                                       |
| C4  | `test(auth): red — private notes are author / assigned-referrer only (#9)` (AC5)                | `canReadPrivateNote is not a function`, etc |
|     | `feat(auth): green — canReadPrivateNote and canWritePrivateNote (#9)`                           | green                                       |
| C5  | `test(auth): red — only the owning referrer edits a profile (#9)` (AC6)                         | `canEditReferrerProfile is not a function`  |
|     | `feat(auth): green — canEditReferrerProfile (#9)`                                               | green                                       |
| C6  | `test(auth): red — only candidates submit requests (#9)` (AC7)                                  | `canSubmitRequest is not a function`        |
|     | `feat(auth): green — canSubmitRequest (#9)`                                                     | green                                       |
| R   | `refactor(auth): …` after any green step that leaves duplication (e.g. shared allow/deny)       | green                                       |
| 9   | `docs(plan): record implementation outcome for #9`                                              | —                                           |

AC1 and AC2 are one cycle because they test the same function and the same branch of logic: the
`partyOf` check already requires role and id to match. A separate AC2 red commit couldn't fail.

## Out of scope

Wiring the policy into pages, Server Actions or route handlers; DB-backed integration tests; the
`StatusChange`-history version of AC4 (ambiguity 1).
