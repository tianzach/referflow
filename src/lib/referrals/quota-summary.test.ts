import { describe, expect, it } from "vitest";
import { RequestStatus } from "@/generated/prisma/enums";
import { quotaUsage, type QuotaRequest, type QuotaUsage } from "./quota";
import { summarizeQuota } from "./quota-summary";

const usage = (
  referredThisMonth: number,
  approvedNotYetReferred: number,
  remaining: number,
): QuotaUsage => ({ referredThisMonth, approvedNotYetReferred, remaining });

describe("AC4: summarises this month's quota usage in one sentence", () => {
  it("with nothing used, says how many are left", () => {
    expect(summarizeQuota(usage(0, 0, 5), 5)).toBe("0 of 5 used this month. 5 left.");
  });

  it("splits what is used into referred and approved but not yet referred", () => {
    expect(summarizeQuota(usage(1, 1, 3), 5)).toBe(
      "2 of 5 used this month (1 referred, 1 approved and not yet referred). 3 left.",
    );
  });

  it("leaves out a part that is zero", () => {
    expect(summarizeQuota(usage(2, 0, 1), 3)).toBe("2 of 3 used this month (2 referred). 1 left.");
    expect(summarizeQuota(usage(0, 2, 0), 2)).toBe(
      "2 of 2 used this month (2 approved and not yet referred). No approvals left this month.",
    );
  });

  it("says so when the quota was lowered below what is already used", () => {
    expect(summarizeQuota(usage(3, 0, 0), 2)).toBe(
      "3 of 2 used this month (3 referred). No approvals left this month.",
    );
  });

  it("reads quotaUsage's UTC month: a referral at 23:59:59 on Nov 30 doesn't count in December", () => {
    const referredAt = (iso: string): QuotaRequest => ({
      referrerId: "ref-1",
      status: RequestStatus.REFERRED,
      statusChanges: [{ to: RequestStatus.REFERRED, createdAt: new Date(iso) }],
    });
    const approved: QuotaRequest = {
      referrerId: "ref-1",
      status: RequestStatus.APPROVED,
      statusChanges: [],
    };
    const requests = [
      referredAt("2026-12-01T00:00:00Z"),
      referredAt("2026-11-30T23:59:59Z"),
      approved,
    ];
    const now = new Date("2026-12-09T12:00:00Z");

    expect(summarizeQuota(quotaUsage({ userId: "ref-1", monthlyQuota: 2 }, requests, now), 2)).toBe(
      "2 of 2 used this month (1 referred, 1 approved and not yet referred). No approvals left this month.",
    );
  });
});
