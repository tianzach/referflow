import type { QuotaUsage } from "./quota";

/**
 * AC4 (#33): this month's quota usage as one sentence, shown on the referrer's profile page and
 * in the queue header. `usage` comes from `quotaUsage`, which owns the counting rules.
 */
export function summarizeQuota(usage: QuotaUsage, monthlyQuota: number): string {
  const { referredThisMonth, approvedNotYetReferred, remaining } = usage;
  const parts = [
    referredThisMonth > 0 && `${referredThisMonth} referred`,
    approvedNotYetReferred > 0 && `${approvedNotYetReferred} approved and not yet referred`,
  ].filter(Boolean);
  const breakdown = parts.length > 0 ? ` (${parts.join(", ")})` : "";
  const left = remaining > 0 ? `${remaining} left.` : "No approvals left this month.";
  return `${referredThisMonth + approvedNotYetReferred} of ${monthlyQuota} used this month${breakdown}. ${left}`;
}
