import { Role } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import type { NewReferralRequestInput } from "@/lib/referrals/request-input";
import { canReach } from "@/lib/referrals/sandbox";
import { planNewRequest, type PlanError } from "@/lib/referrals/submit";

export type SubmitOutcome = { ok: true; id: string } | { ok: false; error: PlanError };

/**
 * Persist a validated submission (#28 AC1, AC2): the request and its first StatusChange in one
 * transaction. The caller has authenticated the candidate and checked the role.
 *
 * Two identical submissions racing each other must not both pass the duplicate check (A04). A
 * transaction-scoped advisory lock on (candidate, referrer) makes the second wait until the
 * first commits, and its check then sees the first request. Unlike SERIALIZABLE isolation, this
 * never makes unrelated candidates' submissions to the same referrer fail.
 */
export function submitRequest(
  candidate: SessionUser,
  input: NewReferralRequestInput,
): Promise<SubmitOutcome> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${candidate.id}), hashtext(${input.referrerId}))`;
    const { email } = await tx.user.findUniqueOrThrow({
      where: { id: candidate.id },
      select: { email: true },
    });
    const found = await tx.referrerProfile.findFirst({
      where: { userId: input.referrerId, user: { role: Role.REFERRER } },
      select: {
        userId: true,
        companies: true,
        acceptingRequests: true,
        user: { select: { email: true } },
      },
    });
    // #48 AC3: a referrer in the other group (test or real) is refused like an unknown one, so
    // a real candidate's request can never reach the shared demo referrer.
    const profile = found && canReach(email, found.user.email) ? found : null;
    const existing = profile
      ? await tx.referralRequest.findMany({
          where: { candidateId: candidate.id, referrerId: profile.userId },
          select: {
            candidateId: true,
            referrerId: true,
            company: true,
            roleTitle: true,
            status: true,
          },
        })
      : [];
    const plan = planNewRequest(candidate.id, input, profile, existing);
    if (!plan.ok) return plan;
    const created = await tx.referralRequest.create({
      data: { ...plan.value.request, statusChanges: { create: plan.value.firstChange } },
      select: { id: true },
    });
    return { ok: true as const, id: created.id };
  });
}
