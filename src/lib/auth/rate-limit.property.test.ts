import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkSignInRate } from "./rate-limit";

/**
 * #56 AC2, property-based: for any history of failed sign-ins, any limit and any window, an
 * attempt is allowed exactly when fewer than the limit failed within the window, and a refusal
 * names a time in the future at which the next attempt is allowed.
 */

const NOW = new Date("2026-12-13T12:00:00Z").getTime();

const limit = fc.record({
  maxFailures: fc.integer({ min: 1, max: 8 }),
  windowMs: fc.integer({ min: 1_000, max: 60 * 60_000 }),
});
/**
 * A limit with a history of failures: how long before now each happened. A negative age is a
 * clock-skewed future failure, which counts as inside the window, the safe side. A third of the
 * ages sit within 2 ms of the window's edge, where an off-by-one would show.
 */
const history = limit.chain((rateLimit) =>
  fc.tuple(
    fc.constant(rateLimit),
    fc.array(
      fc.oneof(
        fc.integer({ min: -10 * 60_000, max: 2 * 60 * 60_000 }),
        fc.integer({ min: rateLimit.windowMs - 2, max: rateLimit.windowMs + 2 }),
      ),
      { maxLength: 20 },
    ),
  ),
);

describe("#56 AC2: the sign-in limit counts exactly the failures inside the window", () => {
  it("allows an attempt exactly when fewer than the limit failed within the window", () => {
    fc.assert(
      fc.property(history, ([rateLimit, failureAges]) => {
        const failures = failureAges.map((age) => new Date(NOW - age));
        const inWindow = failureAges.filter((age) => age < rateLimit.windowMs).length;

        const result = checkSignInRate(failures, new Date(NOW), rateLimit);

        expect(result.ok).toBe(inWindow < rateLimit.maxFailures);
      }),
      { numRuns: 2000 },
    );
  });

  it("when it refuses, retryAt is in the future and the first moment an attempt is allowed", () => {
    fc.assert(
      fc.property(history, ([rateLimit, failureAges]) => {
        const failures = failureAges.map((age) => new Date(NOW - age));
        const result = checkSignInRate(failures, new Date(NOW), rateLimit);
        if (result.ok) return;

        expect(result.retryAt.getTime()).toBeGreaterThan(NOW);
        expect(checkSignInRate(failures, result.retryAt, rateLimit).ok).toBe(true);
        // ...and no later than needed: 1 ms earlier, the attempt is still refused.
        const justBefore = new Date(result.retryAt.getTime() - 1);
        expect(checkSignInRate(failures, justBefore, rateLimit).ok).toBe(false);
      }),
      { numRuns: 2000 },
    );
  });
});
