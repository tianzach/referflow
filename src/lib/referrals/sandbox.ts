/**
 * Test accounts and real accounts never reach each other (#48). The demo accounts are shared by
 * everyone who presses a demo button, so a real candidate's resume link must never land in the
 * demo referrer's queue, and text anyone can put on the demo profile must never reach a real
 * candidate.
 *
 * A test account is one whose email is on a domain reserved for testing (RFC 2606, RFC 6761):
 * the demo accounts and every test fixture use example.com.
 */
const RESERVED_DOMAINS = ["example.com", "example.net", "example.org"];
const RESERVED_TLDS = ["test", "example", "invalid", "localhost"];

const isOrUnder = (domain: string, reserved: string) =>
  domain === reserved || domain.endsWith(`.${reserved}`);

/** True when the address is on a domain reserved for testing, in any case (AC1). */
export function isTestEmail(email: string): boolean {
  const at = email.lastIndexOf("@");
  if (at === -1) return false;
  const domain = email.slice(at + 1).toLowerCase();
  return [...RESERVED_DOMAINS, ...RESERVED_TLDS].some((reserved) => isOrUnder(domain, reserved));
}

/** A candidate can reach a referrer only when both are test accounts or both are real (AC1). */
export function canReach(candidateEmail: string, referrerEmail: string): boolean {
  return isTestEmail(candidateEmail) === isTestEmail(referrerEmail);
}
