import { RequestStatus } from "@/generated/prisma/enums";
import { canEditReferrerProfile, type SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import type { ReferrerProfileInput } from "@/lib/referrals/profile-input";
import { quotaUsage, type QuotaUsage } from "@/lib/referrals/quota";
import { isDemoEmail } from "@/server/demo-accounts";

/** What the profile page shows: the saved fields, whether it's the shared demo account, usage. */
export type OwnProfile = ReferrerProfileInput & { isDemo: boolean; usage: QuotaUsage };

export type SaveProfileOutcome = { ok: true } | { ok: false; error: "FORBIDDEN" };

/**
 * The signed-in referrer's own profile and this month's quota usage (#33 AC3, AC4). Null when the
 * user isn't a referrer, or has no profile row yet. Only the user's own rows are read.
 */
export async function getOwnProfile(user: SessionUser, now: Date): Promise<OwnProfile | null> {
  if (!canEditReferrerProfile(user, { userId: user.id }).ok) return null;
  const profile = await db.referrerProfile.findUnique({
    where: { userId: user.id },
    select: {
      userId: true,
      headline: true,
      companies: true,
      monthlyQuota: true,
      acceptingRequests: true,
      user: { select: { email: true } },
    },
  });
  if (!profile) return null;

  // quotaUsage only reads the REFERRED changes, so the other audit rows aren't loaded.
  const requests = await db.referralRequest.findMany({
    where: { referrerId: user.id },
    select: {
      referrerId: true,
      status: true,
      statusChanges: {
        where: { to: RequestStatus.REFERRED },
        select: { to: true, createdAt: true },
      },
    },
  });
  const { user: owner, ...saved } = profile;
  return {
    headline: saved.headline,
    companies: saved.companies,
    monthlyQuota: saved.monthlyQuota,
    acceptingRequests: saved.acceptingRequests,
    isDemo: isDemoEmail(owner.email),
    usage: quotaUsage(saved, requests, now),
  };
}

/**
 * Save the signed-in referrer's own profile (#33 AC2, AC3). The owner is the session user, never
 * an id from the form. It upserts, so a referrer without a profile row gets one.
 */
export async function saveOwnProfile(
  user: SessionUser,
  input: ReferrerProfileInput,
): Promise<SaveProfileOutcome> {
  if (!canEditReferrerProfile(user, { userId: user.id }).ok)
    return { ok: false, error: "FORBIDDEN" };
  await db.referrerProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...input },
    update: input,
    select: { userId: true },
  });
  return { ok: true };
}
