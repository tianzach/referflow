import { afterAll, describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import { toCandidateView } from "@/lib/referrals/candidate-view";
import { findRequestForCandidatePage } from "@/server/candidate-requests";
import { moveRequest } from "@/server/move-request";
import { submitRequest } from "@/server/submit-request";
import { withdrawRequest } from "@/server/withdraw-request";

/**
 * Issue #35 AC2–AC5 against a real Postgres (tracked in #37, AC3 and AC4): the quota holds under
 * concurrent approvals, every move writes one audit row in the same transaction as the status,
 * and nobody but the assigned referrer learns anything about a request.
 */

const { PENDING, APPROVED, DECLINED, REFERRED, INTERVIEWING, OFFER, CLOSED } = RequestStatus;

const run = `it-move-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const createdUserIds: string[] = [];

async function createUser(
  label: string,
  role: Role,
  profile?: { companies: string[]; monthlyQuota?: number },
): Promise<SessionUser> {
  const user = await db.user.create({
    data: {
      email: `${run}-${label}@example.com`,
      name: `${label} (${run})`,
      role,
      ...(profile && { referrerProfile: { create: profile } }),
    },
    select: { id: true, role: true },
  });
  createdUserIds.push(user.id);
  return user;
}

async function submit(candidate: SessionUser, referrerId: string, roleTitle: string) {
  const result = await submitRequest(candidate, {
    referrerId,
    company: "Stripe",
    roleTitle,
    jobDescription: "Build and operate payment APIs used by millions of businesses worldwide.",
    jobUrl: "https://stripe.com/jobs/123",
    resumeUrl: "https://example.com/resume.pdf",
  });
  if (!result.ok) throw new Error(`setup: ${result.error}`);
  return result.id;
}

const changesOf = (requestId: string) =>
  db.statusChange.findMany({
    where: { requestId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { from: true, to: true, actorId: true, reason: true },
  });

const statusOf = async (id: string) =>
  (await db.referralRequest.findUniqueOrThrow({ where: { id }, select: { status: true } })).status;

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("AC2: approving holds the monthly quota when approvals arrive together", () => {
  it("with one slot left, 10 approvals at once approve exactly one", async () => {
    const referrer = await createUser("quota", Role.REFERRER, {
      companies: ["Stripe"],
      monthlyQuota: 3,
    });
    const candidate = await createUser("quota-candidate", Role.CANDIDATE);
    for (const roleTitle of ["Used 1", "Used 2"]) {
      expect(
        await moveRequest(referrer, await submit(candidate, referrer.id, roleTitle), APPROVED),
      ).toEqual({ ok: true });
    }
    const racing: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      racing.push(await submit(candidate, referrer.id, `Racing ${index}`));
    }

    // Open the pool's connections first. Otherwise the first approval commits on the one warm
    // connection while the others are still connecting, and the approvals never overlap.
    await Promise.all(racing.map(() => db.$queryRaw`SELECT 1 AS warm FROM pg_sleep(0.05)`));
    const results = await Promise.all(racing.map((id) => moveRequest(referrer, id, APPROVED)));

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(
      results.filter((result) => !result.ok && result.error === "QUOTA_EXCEEDED"),
    ).toHaveLength(9);
    expect(
      await db.referralRequest.count({ where: { referrerId: referrer.id, status: APPROVED } }),
    ).toBe(3);
    expect(
      await db.statusChange.count({ where: { requestId: { in: racing }, to: APPROVED } }),
    ).toBe(1);
  });
});

describe("AC3: a decline keeps its reason for the candidate", () => {
  it("writes the reason to the audit row and the request, and the candidate's view shows it", async () => {
    const referrer = await createUser("decline", Role.REFERRER, { companies: ["Stripe"] });
    const candidate = await createUser("decline-candidate", Role.CANDIDATE);
    const id = await submit(candidate, referrer.id, "Engineer");

    expect(
      await moveRequest(referrer, id, DECLINED, "We aren't hiring new grads this quarter."),
    ).toEqual({ ok: true });

    expect(await changesOf(id)).toEqual([
      { from: null, to: PENDING, actorId: candidate.id, reason: null },
      {
        from: PENDING,
        to: DECLINED,
        actorId: referrer.id,
        reason: "We aren't hiring new grads this quarter.",
      },
    ]);
    const row = await findRequestForCandidatePage(id);
    if (!row) throw new Error("the request should exist");
    expect(toCandidateView(row, candidate).declineReason).toBe(
      "We aren't hiring new grads this quarter.",
    );
  });

  it("refuses a decline without a reason and writes nothing", async () => {
    const referrer = await createUser("no-reason", Role.REFERRER, { companies: ["Stripe"] });
    const candidate = await createUser("no-reason-candidate", Role.CANDIDATE);
    const id = await submit(candidate, referrer.id, "Engineer");

    expect(await moveRequest(referrer, id, DECLINED)).toEqual({
      ok: false,
      error: "REASON_REQUIRED",
    });

    expect(await statusOf(id)).toBe(PENDING);
    expect(await changesOf(id)).toHaveLength(1);
  });
});

describe("AC4: every move writes exactly one audit row, from the status it read", () => {
  it("takes a request from pending to offer, one audit row per step, each by the referrer", async () => {
    const referrer = await createUser("walk", Role.REFERRER, { companies: ["Stripe"] });
    const candidate = await createUser("walk-candidate", Role.CANDIDATE);
    const id = await submit(candidate, referrer.id, "Engineer");

    for (const to of [APPROVED, REFERRED, INTERVIEWING, OFFER]) {
      expect(await moveRequest(referrer, id, to)).toEqual({ ok: true });
    }

    expect((await changesOf(id)).map((change) => [change.from, change.to, change.actorId])).toEqual(
      [
        [null, PENDING, candidate.id],
        [PENDING, APPROVED, referrer.id],
        [APPROVED, REFERRED, referrer.id],
        [REFERRED, INTERVIEWING, referrer.id],
        [INTERVIEWING, OFFER, referrer.id],
      ],
    );
    expect(await statusOf(id)).toBe(OFFER);
  });

  it("when the referrer declines while the candidate withdraws, exactly one of them happens", async () => {
    const referrer = await createUser("race", Role.REFERRER, { companies: ["Stripe"] });
    const candidate = await createUser("race-candidate", Role.CANDIDATE);

    for (let round = 0; round < 5; round += 1) {
      const id = await submit(candidate, referrer.id, `Race ${round}`);

      const [declined, withdrawn] = await Promise.all([
        moveRequest(referrer, id, DECLINED, "Not this time."),
        withdrawRequest(candidate, id),
      ]);

      expect([declined.ok, withdrawn.ok].filter(Boolean)).toHaveLength(1);
      const changes = await changesOf(id);
      expect(changes).toHaveLength(2);
      expect(await statusOf(id)).toBe(changes[1]?.to);
    }
  });
});

describe("AC5: nobody else learns the request's stage", () => {
  it("gives the candidate, another referrer and an unknown id NOT_FOUND, even once it's finished", async () => {
    const referrer = await createUser("leak", Role.REFERRER, { companies: ["Stripe"] });
    const otherReferrer = await createUser("leak-other", Role.REFERRER, { companies: ["Stripe"] });
    const candidate = await createUser("leak-candidate", Role.CANDIDATE);
    const id = await submit(candidate, referrer.id, "Engineer");
    for (const to of [APPROVED, REFERRED, INTERVIEWING, OFFER]) await moveRequest(referrer, id, to);

    for (const user of [candidate, otherReferrer]) {
      expect(await moveRequest(user, id, CLOSED)).toEqual({ ok: false, error: "NOT_FOUND" });
      expect(await moveRequest(user, id, APPROVED)).toEqual({ ok: false, error: "NOT_FOUND" });
    }
    expect(await moveRequest(referrer, "does-not-exist", APPROVED)).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
    // The referrer it's addressed to gets the real answer.
    expect(await moveRequest(referrer, id, CLOSED)).toEqual({ ok: false, error: "NOT_ALLOWED" });
    expect(await changesOf(id)).toHaveLength(5);
  });
});
