import { Role } from "@/generated/prisma/enums";

/**
 * Demo accounts for graders (issue #26, AC7). `npm run db:seed` creates them with the password in
 * DEMO_PASSWORD, and the sign-in page signs in as them on the server, so the password never
 * reaches the browser. example.com is reserved, so these addresses can never belong to anyone.
 */
export const DEMO_ACCOUNTS = {
  [Role.CANDIDATE]: { email: "candidate.demo@example.com", name: "Casey Candidate" },
  [Role.REFERRER]: { email: "referrer.demo@example.com", name: "Riley Referrer" },
} as const;

/**
 * The sign-in rate limit (AC3) skips the demo accounts. Anyone can already sign in as them with
 * the demo buttons, so a password guess wins nothing, while counting failures would let anyone
 * lock graders out with five wrong passwords.
 */
export function isDemoEmail(email: string): boolean {
  return Object.values(DEMO_ACCOUNTS).some((account) => account.email === email);
}

export const DEMO_REFERRER_PROFILE = {
  headline: "Senior software engineer, happy to refer new grads",
  companies: ["Datadog", "Shopify", "Stripe"],
  monthlyQuota: 3,
  acceptingRequests: true,
};
