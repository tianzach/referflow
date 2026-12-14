import { describe, expect, it } from "vitest";
import { ASSISTANT_RUN_LIMIT, SIGN_IN_LIMIT, checkSignInRate } from "./rate-limit";

const NOW = new Date("2026-12-08T12:00:00.000Z");
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

describe("AC3: limits failed sign-ins per email in a sliding 15-minute window", () => {
  it("is 5 failures per 15 minutes", () => {
    expect(SIGN_IN_LIMIT).toEqual({ maxFailures: 5, windowMs: 15 * 60_000 });
  });

  it("allows sign-in with no recent failures", () => {
    expect(checkSignInRate([], NOW)).toEqual({ ok: true });
  });

  it("allows sign-in after 4 failures inside the window", () => {
    const failures = [1, 2, 3, 4].map(minutesAgo);
    expect(checkSignInRate(failures, NOW)).toEqual({ ok: true });
  });

  it("refuses the 6th attempt after 5 failures inside the window", () => {
    const failures = [1, 2, 3, 4, 5].map(minutesAgo);
    expect(checkSignInRate(failures, NOW)).toMatchObject({ ok: false, error: "RATE_LIMITED" });
  });

  it("says when to retry: when the oldest failure in the window expires", () => {
    const failures = [10, 2, 3, 4, 5].map(minutesAgo); // unsorted on purpose
    const result = checkSignInRate(failures, NOW);
    expect(result).toEqual({ ok: false, error: "RATE_LIMITED", retryAt: minutesAgo(10 - 15) });
  });

  it("with more failures than the limit, retries once enough of them have expired", () => {
    // 7 failures, limit 5: three must expire, the third-oldest (5 min ago) goes at +10 min.
    const failures = [1, 2, 3, 4, 5, 6, 7].map(minutesAgo);
    expect(checkSignInRate(failures, NOW)).toEqual({
      ok: false,
      error: "RATE_LIMITED",
      retryAt: minutesAgo(5 - 15),
    });
    expect(checkSignInRate(failures, minutesAgo(-10)).ok).toBe(true);
  });

  it("slides: failures older than 15 minutes no longer count", () => {
    const failures = [16, 20, 1, 2, 3, 4].map(minutesAgo);
    expect(checkSignInRate(failures, NOW)).toEqual({ ok: true });
  });

  it("treats a failure exactly 15 minutes old as expired", () => {
    const failures = [15, 1, 2, 3, 4].map(minutesAgo);
    expect(checkSignInRate(failures, NOW)).toEqual({ ok: true });
  });

  it("counts a failure stamped slightly in the future (clock skew) as recent", () => {
    const failures = [-1, 1, 2, 3, 4].map(minutesAgo);
    expect(checkSignInRate(failures, NOW).ok).toBe(false);
  });

  it("accepts a custom limit", () => {
    const failures = [1, 2].map(minutesAgo);
    expect(checkSignInRate(failures, NOW, { maxFailures: 2, windowMs: 60_000 }).ok).toBe(true);
    expect(checkSignInRate(failures, NOW, { maxFailures: 2, windowMs: 5 * 60_000 }).ok).toBe(false);
  });
});

describe("#50 AC4: limits assistant runs per candidate in a sliding one-hour window", () => {
  it("is 5 runs per hour", () => {
    expect(ASSISTANT_RUN_LIMIT).toEqual({ maxFailures: 5, windowMs: 60 * 60_000 });
  });

  it("allows a sixth run only once the oldest of five has aged out", () => {
    const runs = [59, 40, 30, 20, 10].map(minutesAgo);
    expect(checkSignInRate(runs, NOW, ASSISTANT_RUN_LIMIT)).toEqual({
      ok: false,
      error: "RATE_LIMITED",
      retryAt: new Date(minutesAgo(59).getTime() + 60 * 60_000),
    });
  });

  it("allows a run when one of the five is exactly an hour old", () => {
    const runs = [60, 40, 30, 20, 10].map(minutesAgo);
    expect(checkSignInRate(runs, NOW, ASSISTANT_RUN_LIMIT)).toEqual({ ok: true });
  });
});
