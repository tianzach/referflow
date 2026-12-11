import { RequestStatus } from "@/generated/prisma/enums";
import { canWithdrawRequest, type SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import { transition } from "@/lib/referrals/status-machine";

const WITHDRAW_REASON = "Withdrawn by the candidate";

export type WithdrawOutcome =
  { ok: true } | { ok: false; error: "NOT_FOUND" | "NOT_ALLOWED" | "CHANGED" };

/**
 * Withdraw a request for its owner (#28 AC5): policy, then the status machine, then one
 * transaction that closes the request and writes its StatusChange.
 *
 * The update only matches the status the request was read in. If it moved on in the meantime
 * (another withdrawal, or the referrer acted), nothing is written and the result is CHANGED.
 * Someone else's request and an unknown id are both NOT_FOUND.
 */
export async function withdrawRequest(
  user: SessionUser,
  requestId: string,
): Promise<WithdrawOutcome> {
  const request = await db.referralRequest.findUnique({
    where: { id: requestId },
    select: { id: true, candidateId: true, referrerId: true, status: true },
  });
  if (!request || !canWithdrawRequest(user, request).ok) return { ok: false, error: "NOT_FOUND" };

  const move = transition(request, user, RequestStatus.CLOSED, { reason: WITHDRAW_REASON });
  if (!move.ok) return { ok: false, error: "NOT_ALLOWED" };

  return db.$transaction(async (tx) => {
    const updated = await tx.referralRequest.updateMany({
      where: { id: request.id, status: request.status },
      data: { status: RequestStatus.CLOSED },
    });
    if (updated.count !== 1) return { ok: false as const, error: "CHANGED" as const };
    await tx.statusChange.create({ data: move.change });
    return { ok: true as const };
  });
}
