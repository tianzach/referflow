import { afterAll, describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import { getRequestForReferrer, listQueueRequests } from "@/server/referrer-requests";
import { submitRequest } from "@/server/submit-request";

/**
 * Issue #34 AC2 and AC4 against a real Postgres (tracked in #37, AC2): the queue and the request
 * page read only requests addressed to the signed-in referrer.
 */

const run = `it-queue-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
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

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("AC2: the queue holds only requests addressed to me", () => {
  it("lists my requests with the candidate's name, and none addressed to another referrer", async () => {
    const me = await createUser("me", Role.REFERRER, ["Stripe"]);
    const other = await createUser("other", Role.REFERRER, ["Stripe"]);
    const candidate = await createUser("candidate", Role.CANDIDATE);
    const mine = await submit(candidate, me.id, "Mine");
    await submit(candidate, other.id, "Someone else's");

    const rows = await listQueueRequests(me);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: mine,
      company: "Stripe",
      roleTitle: "Mine",
      status: RequestStatus.PENDING,
      candidate: { name: `candidate (${run})` },
    });
  });
});

describe("AC4: the request page opens only for the referrer it is addressed to", () => {
  it("returns the request with the candidate's name and email, and its timeline oldest first", async () => {
    const me = await createUser("page", Role.REFERRER, ["Stripe"]);
    const candidate = await createUser("page-candidate", Role.CANDIDATE);
    const id = await submit(candidate, me.id, "Engineer");
    await db.referralRequest.update({
      where: { id },
      data: {
        status: RequestStatus.APPROVED,
        statusChanges: {
          create: { from: RequestStatus.PENDING, to: RequestStatus.APPROVED, actorId: me.id },
        },
      },
    });

    const row = await getRequestForReferrer(me, id);

    expect(row).toMatchObject({
      id,
      roleTitle: "Engineer",
      status: RequestStatus.APPROVED,
      candidate: { name: `page-candidate (${run})`, email: `${run}-page-candidate@example.com` },
    });
    expect(row?.statusChanges.map((change) => [change.from, change.to])).toEqual([
      [null, RequestStatus.PENDING],
      [RequestStatus.PENDING, RequestStatus.APPROVED],
    ]);
  });

  it("gives the owning candidate, another referrer and an unknown id nothing", async () => {
    const me = await createUser("access", Role.REFERRER, ["Stripe"]);
    const other = await createUser("access-other", Role.REFERRER, ["Stripe"]);
    const candidate = await createUser("access-candidate", Role.CANDIDATE);
    const id = await submit(candidate, me.id, "Engineer");

    expect(await getRequestForReferrer(candidate, id)).toBeNull();
    expect(await getRequestForReferrer(other, id)).toBeNull();
    expect(await getRequestForReferrer(me, "does-not-exist")).toBeNull();
  });
});
