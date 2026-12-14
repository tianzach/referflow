import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/policy";
import type { NewReferralRequestInput } from "@/lib/referrals/request-input";
import { listOpenReferrers } from "@/server/candidate-requests";
import { DEMO_ACCOUNTS } from "@/server/demo-accounts";
import { submitRequest } from "@/server/submit-request";

/**
 * Issue #48 against a real Postgres: test accounts (reserved domains such as example.com, which
 * the demo accounts use) and real accounts never reach each other. Needs the seeded demo referrer.
 */

const run = `it-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const REAL_DOMAIN = "referflow-it.dev";
const createdUserIds: string[] = [];

async function createUser(
  label: string,
  role: Role,
  domain: string,
  companies?: string[],
): Promise<SessionUser> {
  const user = await db.user.create({
    data: {
      email: `${run}-${label}@${domain}`,
      name: `${label} (${run})`,
      role,
      ...(companies && { referrerProfile: { create: { companies, monthlyQuota: 3 } } }),
    },
    select: { id: true, role: true },
  });
  createdUserIds.push(user.id);
  return user;
}

let testReferrer: SessionUser;
let realReferrer: SessionUser;
let testCandidate: SessionUser;
let realCandidate: SessionUser;
let demoReferrerId: string;

const requestTo = (referrer: SessionUser, roleTitle: string): NewReferralRequestInput => ({
  referrerId: referrer.id,
  company: "Stripe",
  roleTitle,
  jobDescription: "Build and operate payment APIs used by millions of businesses worldwide.",
  jobUrl: "https://stripe.com/jobs/123",
  resumeUrl: "https://example.com/resume.pdf",
});

beforeAll(async () => {
  testReferrer = await createUser("test-ref", Role.REFERRER, "example.com", ["Stripe"]);
  realReferrer = await createUser("real-ref", Role.REFERRER, REAL_DOMAIN, ["Stripe"]);
  testCandidate = await createUser("test-cand", Role.CANDIDATE, "example.com");
  realCandidate = await createUser("real-cand", Role.CANDIDATE, REAL_DOMAIN);
  const demo = await db.user.findUniqueOrThrow({
    where: { email: DEMO_ACCOUNTS.REFERRER.email },
    select: { id: true },
  });
  demoReferrerId = demo.id;
});

afterAll(async () => {
  // Requests and status changes cascade with their users.
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("AC2: the referrer picker lists only referrers in the candidate's own group", () => {
  it("never shows a real candidate a test referrer, so never the demo referrer", async () => {
    const ids = (await listOpenReferrers(realCandidate)).map((referrer) => referrer.id);

    expect(ids).toContain(realReferrer.id);
    expect(ids).not.toContain(testReferrer.id);
    expect(ids).not.toContain(demoReferrerId);
  });

  it("never shows a test candidate a real referrer", async () => {
    const ids = (await listOpenReferrers(testCandidate)).map((referrer) => referrer.id);

    expect(ids).toContain(testReferrer.id);
    expect(ids).toContain(demoReferrerId);
    expect(ids).not.toContain(realReferrer.id);
  });

  it("sends no email to the client, only the fields the picker shows", async () => {
    const referrers = await listOpenReferrers(testCandidate);

    expect(referrers.length).toBeGreaterThan(0);
    for (const referrer of referrers) {
      expect(Object.keys(referrer).sort()).toEqual(["companies", "headline", "id", "name"]);
    }
  });
});

describe("AC3: a request across the groups is refused like an unknown referrer", () => {
  it("refuses a real candidate's request to the demo referrer and writes nothing", async () => {
    const demoReferrer = { id: demoReferrerId, role: Role.REFERRER };

    const result = await submitRequest(realCandidate, requestTo(demoReferrer, "Backend Engineer"));

    expect(result).toEqual({ ok: false, error: "REFERRER_NOT_FOUND" });
    expect(await db.referralRequest.count({ where: { candidateId: realCandidate.id } })).toBe(0);
  });

  it("refuses a test candidate's request to a real referrer and writes nothing", async () => {
    const result = await submitRequest(testCandidate, requestTo(realReferrer, "Backend Engineer"));

    expect(result).toEqual({ ok: false, error: "REFERRER_NOT_FOUND" });
    expect(await db.referralRequest.count({ where: { referrerId: realReferrer.id } })).toBe(0);
  });

  it("still accepts requests inside each group", async () => {
    const real = await submitRequest(realCandidate, requestTo(realReferrer, "Platform Engineer"));
    const test = await submitRequest(testCandidate, requestTo(testReferrer, "Platform Engineer"));

    expect(real.ok).toBe(true);
    expect(test.ok).toBe(true);
  });
});
