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

const invalidJson = { ok: false, error: "INVALID_JSON" };

function mismatch(...issues: string[]) {
  return { ok: false, error: "SCHEMA_MISMATCH", issues };
}

/** A marker that must never show up in a failure result (AC7). */
const CANARY = "CANARY-7f3a9c";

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

describe("AC3: INVALID_JSON for text that isn't JSON, SCHEMA_MISMATCH with field paths for the wrong shape", () => {
  it.each([
    ["prose", "Sure! Here is the analysis you asked for."],
    ["an empty string", ""],
    ["only whitespace", "  \n\t "],
    ["a truncated object", raw(valid).slice(0, 40)],
    ["a JavaScript object literal", "{ matchScore: 78 }"],
    ["a trailing comma", '{"matchScore": 78,}'],
  ])("returns INVALID_JSON for %s", (_label, text) => {
    expect(parseAssistantOutput(text)).toEqual(invalidJson);
  });

  it("names a missing field", () => {
    const { matchScore: _omit, ...withoutScore } = valid;
    expect(parseAssistantOutput(raw(withoutScore))).toEqual(mismatch("matchScore"));
  });

  it("names a field of the wrong type", () => {
    expect(parseAssistantOutput(raw({ ...valid, matchScore: "78" }))).toEqual(
      mismatch("matchScore"),
    );
  });

  it("names a list item by its index", () => {
    const prepChecklist: unknown[] = [...valid.prepChecklist];
    prepChecklist[2] = 3;
    expect(parseAssistantOutput(raw({ ...valid, prepChecklist }))).toEqual(
      mismatch("prepChecklist.2"),
    );
    expect(parseAssistantOutput(raw({ ...valid, strengths: [null] }))).toEqual(
      mismatch("strengths.0"),
    );
  });

  it("lists every failing field, in schema order", () => {
    const { blurb: _omit, ...withoutBlurb } = valid;
    expect(parseAssistantOutput(raw({ ...withoutBlurb, gaps: "none" }))).toEqual(
      mismatch("gaps", "blurb"),
    );
  });

  // Decision 3a: valid JSON that isn't an object is reported at the "(root)" path.
  it.each([
    ["an array", "[]"],
    ["a string", '"78"'],
    ["a number", "78"],
    ["null", "null"],
  ])("reports %s at (root)", (_label, text) => {
    expect(parseAssistantOutput(text)).toEqual(mismatch("(root)"));
  });
});

describe("AC7: a failure result never contains the raw model text", () => {
  it.each([
    ["prose", `The candidate ${CANARY} is a strong fit.`],
    ["a truncated object", `{"blurb": "${CANARY}`],
    ["a bare word", CANARY],
  ])("INVALID_JSON from %s carries only the error code", (_label, text) => {
    const result = parseAssistantOutput(text);

    expect(result).toEqual(invalidJson);
    expect(JSON.stringify(result)).not.toContain(CANARY);
  });

  it("SCHEMA_MISMATCH names fields but never echoes their values", () => {
    const result = parseAssistantOutput(raw({ ...valid, matchScore: CANARY, gaps: [CANARY, 1] }));

    expect(result).toEqual(mismatch("matchScore", "gaps.1"));
    expect(JSON.stringify(result)).not.toContain(CANARY);
  });

  it("never reports unknown keys, so a key name can't leak either", () => {
    const { blurb: _omit, ...withoutBlurb } = valid;
    const result = parseAssistantOutput(raw({ ...withoutBlurb, [CANARY]: CANARY }));

    expect(result).toEqual(mismatch("blurb"));
    expect(JSON.stringify(result)).not.toContain(CANARY);
  });
});
