export type RateLimit = { maxFailures: number; windowMs: number };

/** AC3: at most 5 failed sign-ins per email in any 15-minute window (OWASP A07). */
export const SIGN_IN_LIMIT: RateLimit = { maxFailures: 5, windowMs: 15 * 60_000 };

/**
 * #50 AC4: at most 5 AI assistant runs per candidate in any hour. Every run costs model tokens,
 * failed ones included, so `checkSignInRate` counts all of them against this limit.
 */
export const ASSISTANT_RUN_LIMIT: RateLimit = { maxFailures: 5, windowMs: 60 * 60_000 };

export type RateCheck = { ok: true } | { ok: false; error: "RATE_LIMITED"; retryAt: Date };

/**
 * Decide from the timestamps of recent failed sign-ins whether another attempt may run. A failure
 * counts while it is younger than the window, and one exactly `windowMs` old has expired.
 */
export function checkSignInRate(
  failures: readonly Date[],
  now: Date,
  limit: RateLimit = SIGN_IN_LIMIT,
): RateCheck {
  const recent = failures
    .map((failure) => failure.getTime())
    .filter((time) => now.getTime() - time < limit.windowMs)
    .sort((a, b) => a - b);
  if (recent.length < limit.maxFailures) return { ok: true };
  // Attempts reopen once enough of the oldest counted failures have aged out of the window.
  const releasing = recent[recent.length - limit.maxFailures];
  return { ok: false, error: "RATE_LIMITED", retryAt: new Date(releasing + limit.windowMs) };
}
