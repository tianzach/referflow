import { describe, expect, it } from "vitest";
import { parseAssistantInput } from "./input";

const JD = "Build and operate the payment APIs that millions of businesses rely on every day.";
const BACKGROUND = "New grad, two internships building TypeScript APIs and a Stripe side project.";

describe("AC1: parseAssistantInput trims both fields and checks their lengths", () => {
  it("returns the trimmed job description and background", () => {
    expect(
      parseAssistantInput({ jobDescription: `  ${JD}\n`, background: `\t${BACKGROUND} ` }),
    ).toEqual({
      ok: true,
      value: { jobDescription: JD, background: BACKGROUND },
    });
  });

  it.each([50, 20_000])("accepts a %d-character job description", (length) => {
    const result = parseAssistantInput({
      jobDescription: "j".repeat(length),
      background: BACKGROUND,
    });
    expect(result.ok).toBe(true);
  });

  it.each([50, 8_000])("accepts a %d-character background", (length) => {
    const result = parseAssistantInput({ jobDescription: JD, background: "b".repeat(length) });
    expect(result.ok).toBe(true);
  });

  it.each([
    ["49 characters", "j".repeat(49), "Paste the job description, at least 50 characters."],
    [
      "50 spaces around 10 characters",
      `${" ".repeat(25)}${"j".repeat(10)}${" ".repeat(25)}`,
      "Paste the job description, at least 50 characters.",
    ],
    ["20,001 characters", "j".repeat(20_001), "Use at most 20,000 characters."],
  ])("rejects a job description of %s", (_label, jobDescription, message) => {
    expect(parseAssistantInput({ jobDescription, background: BACKGROUND })).toEqual({
      ok: false,
      error: { fieldErrors: { jobDescription: message } },
    });
  });

  it.each([
    ["49 characters", "b".repeat(49), "Describe your background in at least 50 characters."],
    ["8,001 characters", "b".repeat(8_001), "Use at most 8,000 characters."],
  ])("rejects a background of %s", (_label, background, message) => {
    expect(parseAssistantInput({ jobDescription: JD, background })).toEqual({
      ok: false,
      error: { fieldErrors: { background: message } },
    });
  });

  it("reports both fields at once, one message each", () => {
    expect(parseAssistantInput({ jobDescription: "", background: "" })).toEqual({
      ok: false,
      error: {
        fieldErrors: {
          jobDescription: "Paste the job description, at least 50 characters.",
          background: "Describe your background in at least 50 characters.",
        },
      },
    });
  });

  it.each([
    ["missing fields", {}],
    ["non-string fields", { jobDescription: 42, background: ["x"] }],
    ["not an object", "jobDescription=..."],
    ["null", null],
  ])("rejects %s with a message for each field", (_label, input) => {
    expect(parseAssistantInput(input)).toEqual({
      ok: false,
      error: {
        fieldErrors: {
          jobDescription: "Paste the job description, at least 50 characters.",
          background: "Describe your background in at least 50 characters.",
        },
      },
    });
  });

  it("drops unknown fields", () => {
    const result = parseAssistantInput({
      jobDescription: JD,
      background: BACKGROUND,
      resumeUrl: "https://x.io",
    });
    expect(result).toEqual({ ok: true, value: { jobDescription: JD, background: BACKGROUND } });
  });
});
