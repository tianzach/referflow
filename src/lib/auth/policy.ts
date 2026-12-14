import { RequestStatus, Role } from "@/generated/prisma/enums";
import type { PrivateNoteModel, ReferrerProfileModel } from "@/generated/prisma/models";
import { partyOf, type Actor, type RequestParties } from "@/lib/referrals/parties";

/** The session user (`{ id, role }`) that every policy check is made for. */
export type SessionUser = Actor;

export type PolicyError = "FORBIDDEN" | "NOT_REFERRED_YET";

export type PolicyResult<E extends PolicyError = "FORBIDDEN"> =
  { ok: true } | { ok: false; error: E };

/** Most rules are yes/no: allowed, or FORBIDDEN. */
function allowIf(allowed: boolean): PolicyResult {
  return allowed ? { ok: true } : { ok: false, error: "FORBIDDEN" };
}

function isAssignedReferrer(user: SessionUser, request: RequestParties): boolean {
  return partyOf(request, user) === "assignedReferrer";
}

/** `user` is the referrer with this id. Like partyOf, the role must match as well as the id. */
function isReferrer(user: SessionUser, referrerId: string): boolean {
  return user.role === Role.REFERRER && user.id === referrerId;
}

/** The owning candidate and the assigned referrer may see a request; nobody else (AC1, AC2). */
export function canViewRequest(user: SessionUser, request: RequestParties): PolicyResult {
  return allowIf(partyOf(request, user) !== null);
}

/** Interview feedback is candidate-visible: whoever may view the request may read it (AC3). */
export function canReadFeedback(user: SessionUser, request: RequestParties): PolicyResult {
  return canViewRequest(user, request);
}

/** Statuses in which the request has been referred, as listed in issue #9 (AC4). */
const FEEDBACK_STATUSES: ReadonlySet<RequestStatus> = new Set([
  RequestStatus.REFERRED,
  RequestStatus.INTERVIEWING,
  RequestStatus.OFFER,
  RequestStatus.CLOSED,
]);

/**
 * Only the assigned referrer writes feedback, and only after referring (AC4). The party check comes
 * first so a user without access never learns the request's stage.
 */
export function canWriteFeedback(
  user: SessionUser,
  request: RequestParties & { status: RequestStatus },
): PolicyResult<"FORBIDDEN" | "NOT_REFERRED_YET"> {
  if (!isAssignedReferrer(user, request)) return { ok: false, error: "FORBIDDEN" };
  if (!FEEDBACK_STATUSES.has(request.status)) return { ok: false, error: "NOT_REFERRED_YET" };
  return { ok: true };
}

/** A private note is for its (referrer) author only, never the candidate (AC5). */
export function canReadPrivateNote(
  user: SessionUser,
  note: Pick<PrivateNoteModel, "authorId">,
): PolicyResult {
  return allowIf(isReferrer(user, note.authorId));
}

/** Only the assigned referrer adds private notes to a request, in any status (AC5). */
export function canWritePrivateNote(user: SessionUser, request: RequestParties): PolicyResult {
  return allowIf(isAssignedReferrer(user, request));
}

/** A referrer edits only their own companies, quota and availability (AC6). */
export function canEditReferrerProfile(
  user: SessionUser,
  profile: Pick<ReferrerProfileModel, "userId">,
): PolicyResult {
  return allowIf(isReferrer(user, profile.userId));
}

/**
 * Only candidates open referral requests (AC7). This is the role check. The quota and duplicate
 * guard for a specific referrer is `canSubmitRequest` in `src/lib/referrals/quota.ts`, so this one
 * has a name of its own (#18).
 */
export function canOpenRequests(user: SessionUser): PolicyResult {
  return allowIf(user.role === Role.CANDIDATE);
}

/** Only candidates run the AI referral assistant (#50 AC7): it analyzes their own background. */
export function canUseAssistant(user: SessionUser): PolicyResult {
  return allowIf(user.role === Role.CANDIDATE);
}

/**
 * Only the owning candidate withdraws a request (#28 AC5). The status machine also lets the
 * assigned referrer close an approved request, but that is the referrer's own action, recorded
 * differently, so it must not pass as a withdrawal.
 */
export function canWithdrawRequest(user: SessionUser, request: RequestParties): PolicyResult {
  return allowIf(partyOf(request, user) === "owner");
}

/**
 * Only the referrer a request is addressed to reviews it in their queue (#34 AC4). Stricter than
 * canViewRequest: the owner sees the request on their own page, never the referrer's, which shows
 * the candidate's email and the referrer's private notes.
 */
export function canReviewRequest(user: SessionUser, request: RequestParties): PolicyResult {
  return allowIf(isAssignedReferrer(user, request));
}
