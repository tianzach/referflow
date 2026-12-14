import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { RequestStatus } from "@/generated/prisma/enums";
import { canApprove, normalize, quotaUsage, type QuotaRequest } from "./quota";

/**
 * #56 AC3 and AC4, property-based: the monthly quota can't be over-committed whatever the
 * requests look like, and the name matching behind the duplicate guard ignores case and spacing.
 */

const NOW = new Date("2026-12-13T12:00:00Z");
const ME = "ref-1";

/** NOW's quota month in UTC, as the half-open range [MONTH_START, NEXT_MONTH_START). */
const MONTH_START = Date.parse("2026-12-01T00:00:00Z");
const NEXT_MONTH_START = Date.parse("2027-01-01T00:00:00Z");

const status = fc.constantFrom(...Object.values(RequestStatus));
const change = fc.record({
  to: status,
  createdAt: fc.oneof(
    {
      // From the same month last year into next month, so a rule that ignored the year or the
      // month's end would show.
      arbitrary: fc.date({
        min: new Date("2025-12-01T00:00:00Z"),
        max: new Date("2027-01-07T00:00:00Z"),
        noInvalidDate: true,
      }),
      weight: 2,
    },
    {
      // A third within 2 ms of either edge of the month, where an off-by-one would show.
      arbitrary: fc
        .tuple(fc.constantFrom(MONTH_START, NEXT_MONTH_START), fc.integer({ min: -2, max: 2 }))
        .map(([edge, ms]) => new Date(edge + ms)),
      weight: 1,
    },
  ),
});
const request = (referrerId: fc.Arbitrary<string>): fc.Arbitrary<QuotaRequest> =>
  fc.record({ referrerId, status, statusChanges: fc.array(change, { maxLength: 4 }) });
const mine = fc.array(request(fc.constant(ME)), { maxLength: 12 });
const others = fc.array(request(fc.constantFrom("ref-2", "ref-3")), { maxLength: 6 });
const monthlyQuota = fc.integer({ min: 0, max: 15 });

/** The quota rule restated without the code under test: reached REFERRED inside NOW's month. */
function referredThisMonth(requests: readonly QuotaRequest[]): number {
  return requests.filter((item) =>
    item.statusChanges.some(
      (change) =>
        change.to === RequestStatus.REFERRED &&
        change.createdAt.getTime() >= MONTH_START &&
        change.createdAt.getTime() < NEXT_MONTH_START,
    ),
  ).length;
}

function approvedNotYetReferred(requests: readonly QuotaRequest[]): number {
  return requests.filter((item) => item.status === RequestStatus.APPROVED).length;
}

describe("#56 AC3: the quota can't be over-committed", () => {
  it("counts a request as referred this month exactly when it reached REFERRED in NOW's UTC month", () => {
    fc.assert(
      fc.property(monthlyQuota, mine, (quota, requests) => {
        const usage = quotaUsage({ userId: ME, monthlyQuota: quota }, requests, NOW);

        expect(usage.referredThisMonth).toBe(referredThisMonth(requests));
        expect(usage.approvedNotYetReferred).toBe(approvedNotYetReferred(requests));
      }),
      { numRuns: 1000 },
    );
  });

  it("leaves between 0 and the quota, and exactly quota − referred − approved when that's positive", () => {
    fc.assert(
      fc.property(monthlyQuota, mine, (quota, requests) => {
        const usage = quotaUsage({ userId: ME, monthlyQuota: quota }, requests, NOW);

        expect(usage.remaining).toBeGreaterThanOrEqual(0);
        expect(usage.remaining).toBeLessThanOrEqual(quota);
        expect(usage.remaining).toBe(
          Math.max(0, quota - referredThisMonth(requests) - approvedNotYetReferred(requests)),
        );
      }),
      { numRuns: 1000 },
    );
  });

  it("allows an approval exactly when something is left", () => {
    fc.assert(
      fc.property(monthlyQuota, mine, (quota, requests) => {
        const profile = { userId: ME, monthlyQuota: quota };

        expect(canApprove(profile, requests, NOW).ok).toBe(
          quotaUsage(profile, requests, NOW).remaining > 0,
        );
      }),
      { numRuns: 1000 },
    );
  });

  it("never counts another referrer's requests", () => {
    fc.assert(
      fc.property(monthlyQuota, mine, others, (quota, requests, theirs) => {
        const profile = { userId: ME, monthlyQuota: quota };

        expect(quotaUsage(profile, [...requests, ...theirs], NOW)).toEqual(
          quotaUsage(profile, requests, NOW),
        );
      }),
      { numRuns: 1000 },
    );
  });
});

describe("#56 AC4: name matching ignores letter case and spacing", () => {
  const name = fc.string({ unit: "grapheme", maxLength: 24 });
  const spaces = fc.constantFrom(" ", "  ", "\t", "\u00a0", " \n ");

  it("is idempotent", () => {
    fc.assert(
      fc.property(name, (text) => {
        expect(normalize(normalize(text))).toBe(normalize(text));
      }),
      { numRuns: 2000 },
    );
  });

  it("gives the same key whatever the letter case", () => {
    fc.assert(
      fc.property(name, (text) => {
        expect(normalize(text.toUpperCase())).toBe(normalize(text));
        expect(normalize(text.toLowerCase())).toBe(normalize(text));
      }),
      { numRuns: 2000 },
    );
  });

  it("gives a key in small letters", () => {
    // Matching would still work with a key in capitals; this pins the documented form.
    fc.assert(
      fc.property(name, (text) => {
        expect(normalize(text)).toBe(normalize(text).toLowerCase());
      }),
      { numRuns: 1000, examples: [["Jane STREET"]] },
    );
  });

  it("gives the same key whatever the spacing around and between words", () => {
    const word = fc.stringMatching(/^[A-Za-z0-9&.'-]{1,10}$/);
    fc.assert(
      fc.property(
        fc.array(word, { minLength: 1, maxLength: 4 }),
        spaces,
        spaces,
        (words, gap, edge) => {
          expect(normalize(`${edge}${words.join(gap)}${edge}`)).toBe(normalize(words.join(" ")));
        },
      ),
      { numRuns: 1000 },
    );
  });
});
