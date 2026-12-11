import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/policy";
import type { NewReferralRequestInput } from "@/lib/referrals/request-input";
import { submitRequest } from "@/server/submit-request";

/**
 * Issue #28 against a real Postgres: the duplicate guard must hold when identical submissions
 * arrive together, which no unit test with an in-memory list can show.
 */

const run = `it-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const createdUserIds: string[] = [];

async function createUser(label: string, role: Role, companies?: string[]): Promise<SessionUser> {
  const user = await db.user.create({
    data: {
      email: `${run}-${label}@example.com`,
      name: `${label} (${run})`,
      role,
      ...(companies && { referrerProfile: { create: { companies, monthlyQuota: 3 } } }),
    },
    select: { id: true, role: true },
  });
  createdUserIds.push(user.id);
  return user;
}

let referrer: SessionUser;

const inputFor = (roleTitle: string): NewReferralRequestInput => ({
  referrerId: referrer.id,
  company: "stripe",
  roleTitle,
  jobDescription: "Build and operate payment APIs used by millions of businesses worldwide.",
  jobUrl: "https://stripe.com/jobs/123",
  resumeUrl: "https://example.com/resume.pdf",
});

beforeAll(async () => {
  referrer = await createUser("referrer", Role.REFERRER, ["Stripe", "Datadog"]);
});

afterAll(async () => {
  // Requests and status changes cascade with their users.
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("AC1: a submission writes the request and its first status change together", () => {
  it("creates a PENDING request, in the referrer's spelling, with a null → PENDING change", async () => {
    const candidate = await createUser("cand-ac1", Role.CANDIDATE);

    const result = await submitRequest(candidate, inputFor("Software Engineer"));

    expect(result.ok).toBe(true);
    const id = result.ok ? result.id : "";
    const stored = await db.referralRequest.findUniqueOrThrow({
      where: { id },
      select: {
        candidateId: true,
        company: true,
        status: true,
        statusChanges: { select: { from: true, to: true, actorId: true } },
      },
    });
    expect(stored).toEqual({
      candidateId: candidate.id,
      company: "Stripe",
      status: RequestStatus.PENDING,
      statusChanges: [{ from: null, to: RequestStatus.PENDING, actorId: candidate.id }],
    });
  });
});

describe("AC2: only a referrer's profile can receive requests", () => {
  it("refuses a user who isn't a referrer, even if a stray profile row exists for them", async () => {
    const notAReferrer = await createUser("cand-with-profile", Role.CANDIDATE, ["Stripe"]);
    const candidate = await createUser("cand-ac2", Role.CANDIDATE);

    const result = await submitRequest(candidate, {
      ...inputFor("Analyst"),
      referrerId: notAReferrer.id,
    });

    expect(result).toEqual({ ok: false, error: "REFERRER_NOT_FOUND" });
    expect(await db.referralRequest.count({ where: { candidateId: candidate.id } })).toBe(0);
  });
});

describe("AC2: identical submissions racing each other create one request", () => {
  it("lets exactly one of 10 parallel identical submissions through", async () => {
    const candidate = await createUser("cand-race", Role.CANDIDATE);

    const results = await Promise.all(
      Array.from({ length: 10 }, () => submitRequest(candidate, inputFor("Platform Engineer"))),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual(
      Array.from({ length: 9 }, () => ({ ok: false, error: "DUPLICATE_ACTIVE_REQUEST" })),
    );
    expect(await db.referralRequest.count({ where: { candidateId: candidate.id } })).toBe(1);
    expect(await db.statusChange.count({ where: { actorId: candidate.id } })).toBe(1);
  });

  it("doesn't refuse different candidates sending the same role to the same referrer at once", async () => {
    const candidates = await Promise.all(
      Array.from({ length: 5 }, (_, index) => createUser(`cand-many-${index}`, Role.CANDIDATE)),
    );

    const results = await Promise.all(
      candidates.map((candidate) => submitRequest(candidate, inputFor("Data Engineer"))),
    );

    expect(results.every((result) => result.ok)).toBe(true);
  });
});
