import type { Prisma } from "@/generated/prisma/client";
import { RequestStatus } from "@/generated/prisma/enums";
import { canReviewRequest, type SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import { planReferrerMove, type MoveError, type MoveQuota } from "@/lib/referrals/referrer-move";

export type MoveOutcome = { ok: true } | { ok: false; error: MoveError | "NOT_FOUND" | "CHANGED" };

/**
 * Move a request one step for the referrer it's addressed to (#35), in one transaction:
 *
 * - AC2: a transaction-scoped advisory lock per referrer makes their moves run one at a time, so
 *   an approval reads the quota only after the previous approval has committed.
 * - AC5: the policy runs before the status machine. Anyone else, and an unknown id, gets
 *   NOT_FOUND and never learns the request's stage.
 * - AC3, AC4: the update only matches the status that was read, and the audit row is written in
 *   the same transaction. If the request moved meanwhile (the candidate withdrew), nothing is
 *   written and the result is CHANGED.
 */
export function moveRequest(
  referrer: SessionUser,
  requestId: string,
  to: RequestStatus,
  reason?: string,
): Promise<MoveOutcome> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`referrer-moves:${referrer.id}`}))`;
    const request = await tx.referralRequest.findUnique({
      where: { id: requestId },
      select: { id: true, candidateId: true, referrerId: true, status: true },
    });
    if (!request || !canReviewRequest(referrer, request).ok) {
      return { ok: false as const, error: "NOT_FOUND" as const };
    }

    const quota = to === RequestStatus.APPROVED ? await readQuota(tx, referrer.id) : undefined;
    const plan = planReferrerMove({ request, referrer, to, reason, quota });
    if (!plan.ok) return plan;

    const updated = await tx.referralRequest.updateMany({
      where: { id: request.id, status: request.status },
      data: {
        status: to,
        ...(to === RequestStatus.DECLINED && { declineReason: plan.declineReason }),
      },
    });
    if (updated.count !== 1) return { ok: false as const, error: "CHANGED" as const };
    await tx.statusChange.create({ data: plan.change });
    return { ok: true as const };
  });
}

/** The referrer's quota and requests. quotaUsage only reads REFERRED changes, so only those load. */
async function readQuota(tx: Prisma.TransactionClient, referrerId: string): Promise<MoveQuota> {
  const profile = await tx.referrerProfile.findUnique({
    where: { userId: referrerId },
    select: { userId: true, monthlyQuota: true },
  });
  const requests = await tx.referralRequest.findMany({
    where: { referrerId },
    select: {
      referrerId: true,
      status: true,
      statusChanges: {
        where: { to: RequestStatus.REFERRED },
        select: { to: true, createdAt: true },
      },
    },
  });
  // Without a profile there is no quota to approve against.
  return { profile: profile ?? { userId: referrerId, monthlyQuota: 0 }, requests, now: new Date() };
}
