import { partyOf, type Actor, type RequestParties } from "@/lib/referrals/parties";

/** The session user (`{ id, role }`) that every policy check is made for. */
export type SessionUser = Actor;

export type PolicyError = "FORBIDDEN" | "NOT_REFERRED_YET";

export type PolicyResult<E extends PolicyError = "FORBIDDEN"> =
  { ok: true } | { ok: false; error: E };

/** The owning candidate and the assigned referrer may see a request; nobody else (AC1, AC2). */
export function canViewRequest(user: SessionUser, request: RequestParties): PolicyResult {
  if (partyOf(request, user) === null) return { ok: false, error: "FORBIDDEN" };
  return { ok: true };
}

/** Interview feedback is candidate-visible: whoever may view the request may read it (AC3). */
export function canReadFeedback(user: SessionUser, request: RequestParties): PolicyResult {
  return canViewRequest(user, request);
}
