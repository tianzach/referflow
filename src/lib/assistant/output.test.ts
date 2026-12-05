import { describe, expect, it } from "vitest";
import { parseAssistantOutput } from "./output";

// Fixture: a well-formed analysis of a new-grad candidate against a payments SWE job description.
const valid = {
  matchScore: 78,
  strengths: ["Two internships building TypeScript APIs", "Shipped a Stripe-based side project"],
  gaps: ["No production experience with Go"],
  blurb:
    "Jane is a new grad who built payment flows in two internships. She ships quickly and writes careful tests.",
  prepChecklist: [
    "Review the company's public API design guide",
    "Practice an idempotency system-design question",
    "Prepare a story about debugging a production incident",
  ],
};

/** The model's raw text for `value`, the way the Agent SDK hands it over. */
function raw(value: unknown): string {
  return JSON.stringify(value);
}

describe("AC1: returns { ok: true, value } for a valid object and drops unknown keys", () => {
  it("returns the parsed analysis", () => {
    expect(parseAssistantOutput(raw(valid))).toEqual({ ok: true, value: valid });
  });

  it("accepts pretty-printed JSON", () => {
    expect(parseAssistantOutput(JSON.stringify(valid, null, 2))).toEqual({
      ok: true,
      value: valid,
    });
  });

  it("drops keys the schema doesn't define", () => {
    const result = parseAssistantOutput(
      raw({ ...valid, confidence: 0.9, reasoning: "The candidate fits because…" }),
    );

    expect(result).toEqual({ ok: true, value: valid });
    expect(result.ok && Object.keys(result.value).sort()).toEqual([
      "blurb",
      "gaps",
      "matchScore",
      "prepChecklist",
      "strengths",
    ]);
  });
});
