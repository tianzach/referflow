import { afterAll, describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth/policy";
import type { ReferrerProfileInput } from "@/lib/referrals/profile-input";
import { db } from "@/lib/db";
import { getOwnProfile, saveOwnProfile } from "@/server/referrer-profile";
import { submitRequest } from "@/server/submit-request";

/**
 * Issue #33 AC2–AC4 against a real Postgres (tracked in #37, AC1): the profile is written only for
 * the signed-in referrer, it is what new requests are checked against, and its usage line counts
 * only that referrer's requests.
 */

const run = `it-prof-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const createdUserIds: string[] = [];

async function createUser(label: string, role: Role, companies?: string[]): Promise<SessionUser> {
  const user = await db.user.create({
    data: {
      email: `${run}-${label}@example.com`,
      name: `${label} (${run})`,
      role,
      ...(companies && { referrerProfile: { create: { companies } } }),
    },
    select: { id: true, role: true },
  });
  createdUserIds.push(user.id);
  return user;
}

const input: ReferrerProfileInput = {
  headline: "Happy to refer new grads",
  companies: ["Stripe", "Datadog"],
  monthlyQuota: 4,
  acceptingRequests: true,
};

const request = (referrerId: string, company: string, roleTitle: string) => ({
  referrerId,
  company,
  roleTitle,
  jobDescription: "Build and operate payment APIs used by millions of businesses worldwide.",
  jobUrl: "https://stripe.com/jobs/123",
  resumeUrl: "https://example.com/resume.pdf",
});

const companiesOf = async (userId: string) =>
  (await db.referrerProfile.findUniqueOrThrow({ where: { userId }, select: { companies: true } }))
    .companies;

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("AC2: only the signed-in referrer's own profile is written", () => {
  it("refuses a candidate, writes nothing and reads no profile", async () => {
    const candidate = await createUser("candidate", Role.CANDIDATE);

    expect(await saveOwnProfile(candidate, input)).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(await db.referrerProfile.count({ where: { userId: candidate.id } })).toBe(0);
    expect(await getOwnProfile(candidate, new Date())).toBeNull();
  });

  it("saves my profile and leaves another referrer's untouched", async () => {
    const me = await createUser("me", Role.REFERRER, ["Old Co"]);
    const other = await createUser("other", Role.REFERRER, ["Other Co"]);

    expect(await saveOwnProfile(me, input)).toEqual({ ok: true });
    expect(await companiesOf(me.id)).toEqual(["Stripe", "Datadog"]);
    expect(await companiesOf(other.id)).toEqual(["Other Co"]);
  });
});

describe("AC3: saving upserts the profile, and it reads back as saved", () => {
  it("updates an existing profile", async () => {
    const me = await createUser("update", Role.REFERRER, ["Old Co"]);

    await saveOwnProfile(me, input);

    expect(await getOwnProfile(me, new Date())).toMatchObject({ ...input, isDemo: false });
  });

  it("creates the profile of a referrer who has none", async () => {
    const me = await createUser("create", Role.REFERRER);
    expect(await getOwnProfile(me, new Date())).toBeNull();

    await saveOwnProfile(me, { ...input, headline: null });

    expect(await getOwnProfile(me, new Date())).toMatchObject({ ...input, headline: null });
  });

  it("is what new requests are checked against", async () => {
    const me = await createUser("submit", Role.REFERRER, ["Stripe"]);
    const candidate = await createUser("submit-candidate", Role.CANDIDATE);

    await saveOwnProfile(me, { ...input, companies: ["Datadog"] });
    expect(await submitRequest(candidate, request(me.id, "Stripe", "Engineer"))).toEqual({
      ok: false,
      error: "COMPANY_NOT_OFFERED",
    });

    await saveOwnProfile(me, { ...input, acceptingRequests: false });
    expect(await submitRequest(candidate, request(me.id, "Stripe", "Engineer"))).toEqual({
      ok: false,
      error: "NOT_ACCEPTING",
    });
  });
});

describe("AC4: this month's usage counts only my requests, even above a lowered quota", () => {
  it("counts a referral this month and an approved request, not another referrer's", async () => {
    const me = await createUser("usage", Role.REFERRER, ["Stripe"]);
    const other = await createUser("usage-other", Role.REFERRER, ["Stripe"]);
    const candidate = await createUser("usage-candidate", Role.CANDIDATE);

    const submitted = await Promise.all([
      submitRequest(candidate, request(me.id, "Stripe", "Referred role")),
      submitRequest(candidate, request(me.id, "Stripe", "Approved role")),
      submitRequest(candidate, request(other.id, "Stripe", "Someone else's role")),
    ]);
    const [referred, approved, othersApproved] = submitted.map((result) => {
      if (!result.ok) throw new Error(`setup: ${result.error}`);
      return result.id;
    });
    await db.referralRequest.update({
      where: { id: referred },
      data: {
        status: RequestStatus.REFERRED,
        statusChanges: {
          create: { from: RequestStatus.APPROVED, to: RequestStatus.REFERRED, actorId: me.id },
        },
      },
    });
    await db.referralRequest.updateMany({
      where: { id: { in: [approved, othersApproved] } },
      data: { status: RequestStatus.APPROVED },
    });

    await saveOwnProfile(me, { ...input, monthlyQuota: 1 });

    const profile = await getOwnProfile(me, new Date());
    expect(profile?.monthlyQuota).toBe(1);
    expect(profile?.usage).toEqual({
      referredThisMonth: 1,
      approvedNotYetReferred: 1,
      remaining: 0,
    });
  });
});
