import { describe, expect, it } from "vitest";
import { parseReferrerProfile, type ReferrerProfileForm } from "./profile-input";

const form: ReferrerProfileForm = {
  headline: "Staff engineer, happy to refer new grads",
  companies: "Stripe\nDatadog",
  monthlyQuota: "3",
  acceptingRequests: true,
};

function parse(overrides: Partial<ReferrerProfileForm> = {}) {
  return parseReferrerProfile({ ...form, ...overrides });
}

function valueOf(overrides: Partial<ReferrerProfileForm>) {
  const result = parse(overrides);
  if (!result.ok) throw new Error(`expected a valid profile, got ${JSON.stringify(result.error)}`);
  return result.value;
}

function errorsOf(overrides: Partial<ReferrerProfileForm>) {
  const result = parse(overrides);
  if (result.ok) throw new Error("expected the profile to be rejected");
  return result.error.fieldErrors;
}

/** `count` distinct company names, one per line. */
const companyLines = (count: number) =>
  Array.from({ length: count }, (_, index) => `Company ${index + 1}`).join("\n");

describe("AC1: validates the referrer profile input", () => {
  it("accepts a complete profile and returns the cleaned values", () => {
    expect(parse()).toEqual({
      ok: true,
      value: {
        headline: "Staff engineer, happy to refer new grads",
        companies: ["Stripe", "Datadog"],
        monthlyQuota: 3,
        acceptingRequests: true,
      },
    });
  });

  describe("companies, one per line", () => {
    it("trims each line, collapses inner whitespace and drops blank lines", () => {
      expect(valueOf({ companies: "  Jane   Street \r\n\n\tStripe\r   \n" }).companies).toEqual([
        "Jane Street",
        "Stripe",
      ]);
    });

    it("drops duplicates the way the quota guard matches companies, keeping the first spelling", () => {
      expect(valueOf({ companies: "Stripe\n  STRIPE \nDatadog\nstripe" }).companies).toEqual([
        "Stripe",
        "Datadog",
      ]);
    });

    it("allows 20 companies and rejects 21", () => {
      expect(valueOf({ companies: companyLines(20) }).companies).toHaveLength(20);
      expect(errorsOf({ companies: companyLines(21) })).toEqual({
        companies: "List at most 20 companies.",
      });
    });

    it("counts companies after dropping duplicates", () => {
      expect(valueOf({ companies: `${companyLines(20)}\nCOMPANY 1` }).companies).toHaveLength(20);
    });

    it("allows 100 characters per company, the limit of a request's company, and rejects 101", () => {
      expect(valueOf({ companies: "x".repeat(100) }).companies).toEqual(["x".repeat(100)]);
      expect(errorsOf({ companies: `Stripe\n${"x".repeat(101)}` })).toEqual({
        companies: "Keep each company name to 100 characters.",
      });
    });

    it("needs at least one company while accepting requests", () => {
      expect(errorsOf({ companies: " \n \n" })).toEqual({
        companies: "Add at least one company, or stop accepting requests.",
      });
    });

    it("allows an empty list when not accepting requests", () => {
      expect(valueOf({ companies: "", acceptingRequests: false })).toMatchObject({
        companies: [],
        acceptingRequests: false,
      });
    });
  });

  describe("monthly quota", () => {
    it.each([
      ["1", 1],
      ["50", 50],
      [" 7 ", 7],
      ["007", 7],
    ])("accepts %j as %d", (raw, quota) => {
      expect(valueOf({ monthlyQuota: raw }).monthlyQuota).toBe(quota);
    });

    it.each(["0", "51", "2.5", "-1", "1e1", "0x10", "", "abc"])("rejects %j", (raw) => {
      expect(errorsOf({ monthlyQuota: raw })).toEqual({
        monthlyQuota: "Enter a whole number from 1 to 50.",
      });
    });
  });

  describe("headline", () => {
    it("is optional: a blank headline is stored as null", () => {
      expect(valueOf({ headline: "   " }).headline).toBeNull();
    });

    it("is trimmed", () => {
      expect(valueOf({ headline: "  Happy to help  " }).headline).toBe("Happy to help");
    });

    it("allows 120 characters and rejects 121", () => {
      expect(valueOf({ headline: "x".repeat(120) }).headline).toHaveLength(120);
      expect(errorsOf({ headline: "x".repeat(121) })).toEqual({
        headline: "Keep the headline to 120 characters.",
      });
    });
  });

  it("reports one message for each invalid field at once", () => {
    expect(errorsOf({ headline: "x".repeat(121), companies: "", monthlyQuota: "0" })).toEqual({
      headline: "Keep the headline to 120 characters.",
      companies: "Add at least one company, or stop accepting requests.",
      monthlyQuota: "Enter a whole number from 1 to 50.",
    });
  });
});
