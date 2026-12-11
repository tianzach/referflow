import { describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import type { QuotaRequest } from "./quota";
import { parseMoveInput, planReferrerMove, type MoveQuota } from "./referrer-move";

const { PENDING, APPROVED, DECLINED, REFERRED, INTERVIEWING, OFFER, CLOSED } = RequestStatus;

const referrer = { id: "ref-1", role: Role.REFERRER };
const NOW = new Date("2026-12-11T12:00:00Z");

const requestIn = (status: RequestStatus) => ({
  id: "req-1",
  candidateId: "cand-1",
  referrerId: "ref-1",
  status,
});

const approvedElsewhere: QuotaRequest = {
  referrerId: "ref-1",
  status: APPROVED,
  statusChanges: [],
};

function quota(monthlyQuota: number, requests: readonly QuotaRequest[] = []): MoveQuota {
  return { profile: { userId: "ref-1", monthlyQuota }, requests, now: NOW };
}

const change = (from: RequestStatus, to: RequestStatus, reason: string | null = null) => ({
  requestId: "req-1",
  from,
  to,
  actorId: "ref-1",
  reason,
});

describe("AC2: approving checks the monthly quota", () => {
  it("approves a pending request while the quota has room", () => {
    expect(
      planReferrerMove({ request: requestIn(PENDING), referrer, to: APPROVED, quota: quota(1) }),
    ).toEqual({ ok: true, change: change(PENDING, APPROVED), declineReason: null });
  });

  it("refuses with QUOTA_EXCEEDED once this month is used up", () => {
    expect(
      planReferrerMove({
        request: requestIn(PENDING),
        referrer,
        to: APPROVED,
        quota: quota(1, [approvedElsewhere]),
      }),
    ).toEqual({ ok: false, error: "QUOTA_EXCEEDED" });
  });

  it("checks the status machine first, so an impossible approval isn't reported as the quota", () => {
    expect(
      planReferrerMove({
        request: requestIn(REFERRED),
        referrer,
        to: APPROVED,
        quota: quota(1, [approvedElsewhere]),
      }),
    ).toEqual({ ok: false, error: "NOT_ALLOWED" });
  });

  it("can't approve without the quota data (a programmer error)", () => {
    expect(() => planReferrerMove({ request: requestIn(PENDING), referrer, to: APPROVED })).toThrow(
      /quota/,
    );
  });
});

describe("AC3: declining needs a reason, which is kept for the candidate", () => {
  it("declines with the trimmed reason in the audit row and as the decline reason", () => {
    expect(
      planReferrerMove({
        request: requestIn(PENDING),
        referrer,
        to: DECLINED,
        reason: "  We aren't hiring new grads this quarter.  ",
      }),
    ).toEqual({
      ok: true,
      change: change(PENDING, DECLINED, "We aren't hiring new grads this quarter."),
      declineReason: "We aren't hiring new grads this quarter.",
    });
  });

  it.each([undefined, "", "   "])("refuses REASON_REQUIRED for the reason %j", (reason) => {
    expect(
      planReferrerMove({ request: requestIn(PENDING), referrer, to: DECLINED, reason }),
    ).toEqual({ ok: false, error: "REASON_REQUIRED" });
  });
});

describe("AC4: the later moves take an optional reason", () => {
  it.each([
    [APPROVED, REFERRED],
    [REFERRED, INTERVIEWING],
    [INTERVIEWING, OFFER],
    [APPROVED, CLOSED],
    [REFERRED, CLOSED],
    [INTERVIEWING, CLOSED],
  ])("%s → %s, with or without a reason", (from, to) => {
    expect(planReferrerMove({ request: requestIn(from), referrer, to })).toEqual({
      ok: true,
      change: change(from, to),
      declineReason: null,
    });
    expect(planReferrerMove({ request: requestIn(from), referrer, to, reason: " Done " })).toEqual({
      ok: true,
      change: change(from, to, "Done"),
      declineReason: null,
    });
  });
});

describe("AC5: a move the status machine doesn't give the referrer is NOT_ALLOWED", () => {
  it.each([
    ["withdrawing a pending request, which is the candidate's move", PENDING, CLOSED],
    ["skipping a stage", PENDING, REFERRED],
    ["leaving a terminal status", OFFER, CLOSED],
    ["moving to the status it's already in", REFERRED, REFERRED],
  ])("%s", (_label, from, to) => {
    expect(planReferrerMove({ request: requestIn(from), referrer, to })).toEqual({
      ok: false,
      error: "NOT_ALLOWED",
    });
  });
});

describe("Input: the move form is validated with Zod", () => {
  it("accepts a request id, a target status and a trimmed reason", () => {
    expect(
      parseMoveInput({ requestId: " req-1 ", to: "DECLINED", reason: "  Not a fit.  " }),
    ).toEqual({ ok: true, value: { requestId: "req-1", to: DECLINED, reason: "Not a fit." } });
  });

  it("treats a blank reason as none", () => {
    expect(parseMoveInput({ requestId: "req-1", to: "REFERRED", reason: "  " })).toEqual({
      ok: true,
      value: { requestId: "req-1", to: REFERRED, reason: undefined },
    });
  });

  it.each(["PENDING", "HIRED", ""])("refuses %j as a target status", (to) => {
    expect(parseMoveInput({ requestId: "req-1", to, reason: "" })).toEqual({
      ok: false,
      error: { fieldErrors: { to: "Choose one of the steps shown." } },
    });
  });

  it("refuses a reason over 500 characters", () => {
    expect(parseMoveInput({ requestId: "req-1", to: "CLOSED", reason: "x".repeat(501) })).toEqual({
      ok: false,
      error: { fieldErrors: { reason: "Keep the reason to 500 characters." } },
    });
    expect(parseMoveInput({ requestId: "req-1", to: "CLOSED", reason: "x".repeat(500) }).ok).toBe(
      true,
    );
  });

  it("refuses a missing or oversized request id", () => {
    for (const requestId of ["", "x".repeat(65)]) {
      expect(parseMoveInput({ requestId, to: "CLOSED", reason: "" })).toEqual({
        ok: false,
        error: { fieldErrors: { requestId: "That request can't be found." } },
      });
    }
  });
});
