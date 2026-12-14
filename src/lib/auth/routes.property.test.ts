import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { safeCallbackUrl } from "./routes";

/**
 * #56 AC1, property-based: whatever arrives as `callbackUrl`, sign-in only ever redirects to a
 * path on this site. The generator mixes arbitrary Unicode with the fragments open-redirect
 * attacks are built from, so most runs come close to a bypass.
 */

const FALLBACK = "/candidate";
/** Where a target is resolved: any site works, since a safe target is a path on it. */
const ORIGIN = "https://app.example";

const fragment = fc.oneof(
  fc.string({ unit: "binary", maxLength: 8 }),
  fc.constantFrom(
    "/",
    "//",
    "\\",
    "/\\",
    "\\/",
    "%2F",
    "%2f",
    "%5C",
    "%2F%2F",
    "%252F",
    "\t",
    "\n",
    "\r",
    " ",
    ".",
    "..",
    "/./",
    "@",
    ":",
    "?",
    "#",
    "evil.example",
    "http:",
    "https:",
    "javascript:",
    "sign-in",
    "/sign-up",
    "candidate",
  ),
);
const callbackUrl = fc.array(fragment, { maxLength: 8 }).map((parts) => parts.join(""));

describe("#56 AC1: callbackUrl never redirects off the site", () => {
  it("returns the fallback or a same-site path, for any input", () => {
    fc.assert(
      fc.property(callbackUrl, (raw) => {
        const target = safeCallbackUrl(raw, FALLBACK);
        if (target === FALLBACK) return;
        expect(target.startsWith("/")).toBe(true);
        expect(target.startsWith("//")).toBe(false);
        expect(target).not.toMatch(/[\\\t\n\r]/);
        expect(new URL(target, ORIGIN).origin).toBe(ORIGIN);
      }),
      { numRuns: 5000 },
    );
  });

  it("keeps a plain same-site path as it is", () => {
    const segment = fc.stringMatching(/^[a-z0-9-]{1,12}$/);
    fc.assert(
      fc.property(fc.array(segment, { minLength: 1, maxLength: 4 }), (segments) => {
        const path = `/candidate/${segments.join("/")}`;
        expect(safeCallbackUrl(path, FALLBACK)).toBe(path);
      }),
    );
  });
});
