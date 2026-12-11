import { z } from "zod";
import { verifyCredentials, type AuthenticatedUser, type CredentialStore } from "./credentials";
import { SIGN_IN_LIMIT, checkSignInRate, type RateLimit } from "./rate-limit";
import { emailSchema } from "./sign-up-input";

/** The attempt log (the SignInAttempt table), injected so the rule stays pure. */
export type AttemptStore = {
  /** Log an attempt before its password is checked, and return its id. */
  recordAttempt(email: string, at: Date): Promise<string>;
  /** When this email's other logged attempts since `since` happened, leaving out `exceptId`. */
  attemptsSince(email: string, since: Date, exceptId: string): Promise<Date[]>;
  /** Drop one attempt: one that was refused before its password was checked. */
  forgetAttempt(id: string): Promise<void>;
  /** Drop every attempt for this email, after it signs in. */
  clearAttempts(email: string): Promise<void>;
};

export type SignInStore = CredentialStore & AttemptStore;

export type SignInResult =
  | { ok: true; value: AuthenticatedUser }
  | { ok: false; error: "INVALID_CREDENTIALS" }
  | { ok: false; error: "RATE_LIMITED"; retryAt: Date };

export type SignInOptions = {
  now: Date;
  limit?: RateLimit;
  /** Emails that skip the limit (the shared demo accounts). */
  isExempt?: (email: string) => boolean;
};

const emailOnly = z.object({ email: emailSchema });

/**
 * AC2 + AC3: one sign-in attempt. The attempt is logged *before* the password check and counts
 * as a failure until it succeeds, so attempts that arrive together see each other: the n-th to
 * count sees at least n-1 others, and at most `maxFailures` of them reach bcrypt. Unknown emails
 * are logged too, so being rate-limited doesn't reveal that an account exists.
 */
export async function attemptSignIn(
  input: unknown,
  store: SignInStore,
  { now, limit = SIGN_IN_LIMIT, isExempt }: SignInOptions,
): Promise<SignInResult> {
  const parsed = emailOnly.safeParse(input);
  if (!parsed.success) return verifyCredentials(input, store);
  const { email } = parsed.data;
  if (isExempt?.(email)) return verifyCredentials(input, store);

  const attemptId = await store.recordAttempt(email, now);
  const since = new Date(now.getTime() - limit.windowMs);
  const others = await store.attemptsSince(email, since, attemptId);
  const rate = checkSignInRate(others, now, limit);
  if (!rate.ok) {
    // A refused attempt never reached the password check, so it doesn't extend the lockout.
    await store.forgetAttempt(attemptId);
    return rate;
  }

  const result = await verifyCredentials(input, store);
  if (result.ok) await store.clearAttempts(email);
  return result;
}
