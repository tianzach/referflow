import { z } from "zod";
import { RequestStatus } from "@/generated/prisma/enums";
import { canApprove, type QuotaProfile, type QuotaRequest } from "./quota";
import { transition, type Actor, type RequestRef, type StatusChangeRecord } from "./status-machine";

/** The quota an approval is checked against, read inside the move's transaction. */
export type MoveQuota = { profile: QuotaProfile; requests: readonly QuotaRequest[]; now: Date };

export type MoveError = "NOT_ALLOWED" | "REASON_REQUIRED" | "QUOTA_EXCEEDED";

export type MoveResult =
  | { ok: true; change: StatusChangeRecord; declineReason: string | null }
  | { ok: false; error: MoveError };

/**
 * #35: the referrer moves a request one step through the pipeline. The status machine decides
 * which moves exist (AC1, AC5) and trims the reason, which a decline requires (AC3). An approval
 * must also fit this month's quota (AC2). Access is the caller's job: run the policy first, so a
 * user without access gets NOT_FOUND and never learns the request's stage.
 */
export function planReferrerMove({
  request,
  referrer,
  to,
  reason,
  quota,
}: {
  request: RequestRef;
  referrer: Actor;
  to: RequestStatus;
  reason?: string;
  quota?: MoveQuota;
}): MoveResult {
  const move = transition(request, referrer, to, { reason });
  if (!move.ok) {
    return {
      ok: false,
      error: move.error === "REASON_REQUIRED" ? "REASON_REQUIRED" : "NOT_ALLOWED",
    };
  }
  if (to === RequestStatus.APPROVED) {
    if (!quota) throw new Error("planReferrerMove: approving needs the referrer's quota");
    if (!canApprove(quota.profile, quota.requests, quota.now).ok) {
      return { ok: false, error: "QUOTA_EXCEEDED" };
    }
  }
  return {
    ok: true,
    change: move.change,
    declineReason: to === RequestStatus.DECLINED ? move.change.reason : null,
  };
}

const { APPROVED, DECLINED, REFERRED, INTERVIEWING, OFFER, CLOSED } = RequestStatus;

/** The statuses a referrer's form may ask for; PENDING is only ever the start. */
const MOVE_TARGETS = [APPROVED, DECLINED, REFERRED, INTERVIEWING, OFFER, CLOSED] as const;

export type MoveForm = { requestId: string; to: string; reason: string };
export type MoveInput = { requestId: string; to: RequestStatus; reason: string | undefined };
export type MoveFieldErrors = Partial<Record<keyof MoveForm, string>>;
export type MoveInputResult =
  { ok: true; value: MoveInput } | { ok: false; error: { fieldErrors: MoveFieldErrors } };

const requestIdSchema = z.string().trim().min(1).max(64);
const toSchema = z.enum(MOVE_TARGETS);
const reasonSchema = z
  .string()
  .trim()
  .max(500)
  .transform((reason) => reason || undefined);

/** #35: validate the move form; on failure, one message per invalid field. */
export function parseMoveInput(form: MoveForm): MoveInputResult {
  const requestId = requestIdSchema.safeParse(form.requestId);
  const to = toSchema.safeParse(form.to);
  const reason = reasonSchema.safeParse(form.reason);

  const fieldErrors: MoveFieldErrors = {};
  if (!requestId.success) fieldErrors.requestId = "That request can't be found.";
  if (!to.success) fieldErrors.to = "Choose one of the steps shown.";
  if (!reason.success) fieldErrors.reason = "Keep the reason to 500 characters.";

  if (!requestId.success || !to.success || !reason.success) {
    return { ok: false, error: { fieldErrors } };
  }
  return { ok: true, value: { requestId: requestId.data, to: to.data, reason: reason.data } };
}
