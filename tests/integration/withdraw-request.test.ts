import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import { submitRequest } from "@/server/submit-request";
import { withdrawRequest } from "@/server/withdraw-request";

/**
 * Issue #28 AC5 against a real Postgres: the write itself re-checks the status, so a request is
 * closed once, by its owner, and only from a status the status machine allows.
 */

const run = `it-wd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const createdUserIds: string[] = [];
let referrer: SessionUser;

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

/** A fresh candidate with one PENDING request to the shared referrer. */
async function pendingRequest(label: string) {
  const candidate = await createUser(label, Role.CANDIDATE);
  const result = await submitRequest(candidate, {
    referrerId: referrer.id,
    company: "Stripe",
    roleTitle: `Engineer ${label}`,
    jobDescription: "Build and operate payment APIs used by millions of businesses worldwide.",
    jobUrl: "https://stripe.com/jobs/123",
    resumeUrl: "https://example.com/resume.pdf",
  });
  if (!result.ok) throw new Error(`setup: ${result.error}`);
  return { candidate, requestId: result.id };
}

const closings = (requestId: string) =>
  db.statusChange.findMany({
    where: { requestId, to: RequestStatus.CLOSED },
    select: { from: true, actorId: true, reason: true },
  });
const statusOf = async (requestId: string) =>
  (await db.referralRequest.findUniqueOrThrow({ where: { id: requestId } })).status;

beforeAll(async () => {
  referrer = await createUser("referrer", Role.REFERRER, ["Stripe"]);
});

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("AC5: withdrawing re-checks the status inside the write", () => {
  it("closes a pending request once, with one audit row, when 10 withdrawals arrive together", async () => {
    const { candidate, requestId } = await pendingRequest("race");

    const results = await Promise.all(
      Array.from({ length: 10 }, () => withdrawRequest(candidate, requestId)),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await statusOf(requestId)).toBe(RequestStatus.CLOSED);
    expect(await closings(requestId)).toEqual([
      { from: RequestStatus.PENDING, actorId: candidate.id, reason: "Withdrawn by the candidate" },
    ]);
  });

  it("leaves a request the status machine won't let the candidate close unchanged", async () => {
    const { candidate, requestId } = await pendingRequest("referred");
    await db.referralRequest.update({
      where: { id: requestId },
      data: { status: RequestStatus.REFERRED },
    });

    expect(await withdrawRequest(candidate, requestId)).toEqual({
      ok: false,
      error: "NOT_ALLOWED",
    });
    expect(await statusOf(requestId)).toBe(RequestStatus.REFERRED);
    expect(await closings(requestId)).toEqual([]);
  });

  it("refuses the assigned referrer and other candidates as if the request didn't exist", async () => {
    const { requestId } = await pendingRequest("others");
    await db.referralRequest.update({
      where: { id: requestId },
      data: { status: RequestStatus.APPROVED },
    });
    const stranger = await createUser("stranger", Role.CANDIDATE);

    for (const user of [referrer, stranger]) {
      expect(await withdrawRequest(user, requestId)).toEqual({ ok: false, error: "NOT_FOUND" });
    }
    expect(await withdrawRequest(stranger, "does-not-exist")).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
    expect(await statusOf(requestId)).toBe(RequestStatus.APPROVED);
    expect(await closings(requestId)).toEqual([]);
  });
});
