import { describe, expect, it } from "vitest";
import { newReferralRequestSchema } from "./request-input";

const JOB_DESCRIPTION =
  "Build and operate payment APIs used by millions of businesses. Experience with TypeScript is a plus.";

// Every text field has spaces around it, so the trim test covers each one.
const validInput = {
  referrerId: " ref_123 ",
  company: "  Stripe ",
  roleTitle: " New Grad Software Engineer ",
  jobDescription: `\n  ${JOB_DESCRIPTION}  \n`,
  jobUrl: "https://stripe.com/jobs/listing/new-grad-swe/123",
  resumeUrl: "https://drive.google.com/file/d/abc/view",
  candidateNote: "  We met at the NEU alumni panel. ",
};

describe("newReferralRequestSchema", () => {
  it("accepts a complete request and trims text fields", () => {
    const result = newReferralRequestSchema.safeParse(validInput);

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      referrerId: "ref_123",
      company: "Stripe",
      roleTitle: "New Grad Software Engineer",
      jobDescription: JOB_DESCRIPTION,
      jobUrl: validInput.jobUrl,
      resumeUrl: validInput.resumeUrl,
      candidateNote: "We met at the NEU alumni panel.",
    });
  });

  it("checks the job description's length after trimming", () => {
    const padded = `${"x".repeat(49)}${" ".repeat(20)}`;
    const result = newReferralRequestSchema.safeParse({ ...validInput, jobDescription: padded });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["jobDescription"]);
  });

  it("rejects a blank referrer", () => {
    const result = newReferralRequestSchema.safeParse({ ...validInput, referrerId: "   " });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["referrerId"]);
  });

  it("treats candidateNote as optional", () => {
    const { candidateNote: _omit, ...withoutNote } = validInput;
    expect(newReferralRequestSchema.safeParse(withoutNote).success).toBe(true);
  });

  it("rejects a missing or blank company", () => {
    expect(newReferralRequestSchema.safeParse({ ...validInput, company: "   " }).success).toBe(
      false,
    );
    const { company: _omit, ...withoutCompany } = validInput;
    expect(newReferralRequestSchema.safeParse(withoutCompany).success).toBe(false);
  });

  it("rejects a job description shorter than 50 characters", () => {
    const result = newReferralRequestSchema.safeParse({ ...validInput, jobDescription: "SWE" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["jobDescription"]);
  });

  it.each([
    ["http (not https)", "http://drive.google.com/file/d/abc"],
    ["javascript: scheme", "javascript:alert(1)"],
    ["a scheme that only starts with https", "httpsx://drive.google.com/file/d/abc"],
    ["a scheme that only ends with https", "xhttps://drive.google.com/file/d/abc"],
    ["not a URL", "my resume"],
  ])("rejects a resume link that is %s", (_label, resumeUrl) => {
    const result = newReferralRequestSchema.safeParse({ ...validInput, resumeUrl });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["resumeUrl"]);
  });

  it("rejects a non-https job URL", () => {
    const result = newReferralRequestSchema.safeParse({
      ...validInput,
      jobUrl: "ftp://jobs.example.com/1",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a candidate note longer than 1000 characters", () => {
    const result = newReferralRequestSchema.safeParse({
      ...validInput,
      candidateNote: "x".repeat(1001),
    });
    expect(result.success).toBe(false);
  });
});
