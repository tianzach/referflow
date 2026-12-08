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

/** `body` inside a markdown code fence with the given info string, as models often reply (AC2). */
function fenced(body: string, info = "json"): string {
  return "```" + info + "\n" + body + "\n```";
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

describe("AC2: accepts output wrapped in a ```json or bare ``` code fence", () => {
  it.each([
    ["a ```json fence", fenced(raw(valid))],
    ["a bare ``` fence", fenced(raw(valid), "")],
    ["an upper-case ```JSON fence", fenced(raw(valid), "JSON")],
    ["a fence around pretty-printed JSON", fenced(JSON.stringify(valid, null, 2))],
    ["a fence with whitespace around it", `\n  ${fenced(raw(valid))}  \n\n`],
    ["a fence on a single line", "```json " + raw(valid) + " ```"],
  ])("accepts %s", (_label, text) => {
    expect(parseAssistantOutput(text)).toEqual({ ok: true, value: valid });
  });

  it("leaves the word json alone inside a bare fence", () => {
    const value = { ...valid, blurb: "Jane designed JSON APIs in two internships." };
    expect(parseAssistantOutput(fenced(raw(value), ""))).toEqual({ ok: true, value });
  });

  it("still validates the fenced JSON", () => {
    expect(parseAssistantOutput(fenced(raw({ ...valid, matchScore: "high" })))).toEqual(
      mismatch("matchScore"),
    );
  });

  // Decision 1a: only a fence around the whole output counts; anything else stays INVALID_JSON.
  it.each([
    ["prose before the fence", `Here is the analysis:\n${fenced(raw(valid))}`],
    ["prose after the fence", `${fenced(raw(valid))}\nLet me know if you need changes.`],
    ["another info string", fenced(raw(valid), "js")],
    ["an unclosed fence", "```json\n" + raw(valid)],
    ["a closing fence missing a backtick", fenced(raw(valid)).slice(0, -1)],
    ["an opening fence missing a backtick", fenced(raw(valid), "").slice(1)],
    ["two fenced blocks", `${fenced(raw(valid))}\n${fenced(raw(valid))}`],
  ])("returns INVALID_JSON for %s", (_label, text) => {
    expect(parseAssistantOutput(text)).toEqual(invalidJson);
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

describe("AC4: matchScore must be an integer from 0 to 100", () => {
  it.each([0, 1, 78, 99, 100])("accepts %d", (matchScore) => {
    expect(parseAssistantOutput(raw({ ...valid, matchScore }))).toEqual({
      ok: true,
      value: { ...valid, matchScore },
    });
  });

  it("accepts 78.0, which JSON.parse reads as the integer 78", () => {
    const text = raw(valid).replace('"matchScore":78', '"matchScore":78.0');
    expect(text).toContain("78.0");
    expect(parseAssistantOutput(text)).toEqual({ ok: true, value: valid });
  });

  it.each([
    ["a fraction", 78.5],
    ["a negative fraction", -0.5],
    ["just above 100", 100.1],
    ["below 0", -1],
    ["above 100", 101],
    ["a percentage-like 1000", 1000],
  ])("rejects %s (%d)", (_label, matchScore) => {
    expect(parseAssistantOutput(raw({ ...valid, matchScore }))).toEqual(mismatch("matchScore"));
  });
});

type ListField = "strengths" | "gaps" | "prepChecklist";
const LIST_FIELDS: ListField[] = ["strengths", "gaps", "prepChecklist"];

/** `n` distinct, valid list items. */
function items(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `Item ${i + 1}`);
}

/** `valid` with `item` put first in `field`, so it is reported at `<field>.0`. */
function withFirstItem(field: ListField, item: string) {
  return { ...valid, [field]: [item, ...valid[field]] };
}

describe("AC5: blurb 1–600 chars, strengths/gaps ≤ 5, prepChecklist 3–10, items 1–200, trimmed first", () => {
  it.each([
    ["1 character", "A"],
    ["600 characters", "x".repeat(600)],
  ])("accepts a blurb of %s", (_label, blurb) => {
    expect(parseAssistantOutput(raw({ ...valid, blurb }))).toEqual({
      ok: true,
      value: { ...valid, blurb },
    });
  });

  it.each([
    ["empty", ""],
    ["only whitespace", "  \n\t "],
    ["601 characters", "x".repeat(601)],
  ])("rejects a blurb that is %s", (_label, blurb) => {
    expect(parseAssistantOutput(raw({ ...valid, blurb }))).toEqual(mismatch("blurb"));
  });

  it("trims the blurb before checking its length", () => {
    const blurb = "x".repeat(600);
    expect(parseAssistantOutput(raw({ ...valid, blurb: `  ${blurb}\n ` }))).toEqual({
      ok: true,
      value: { ...valid, blurb },
    });
  });

  it.each([
    ["strengths", 0],
    ["strengths", 5],
    ["gaps", 0],
    ["gaps", 5],
    ["prepChecklist", 3],
    ["prepChecklist", 10],
  ] as const)("accepts %s with %d items", (field, n) => {
    const value = { ...valid, [field]: items(n) };
    expect(parseAssistantOutput(raw(value))).toEqual({ ok: true, value });
  });

  it.each([
    ["strengths", 6],
    ["gaps", 6],
    ["prepChecklist", 0],
    ["prepChecklist", 2],
    ["prepChecklist", 11],
  ] as const)("rejects %s with %d items", (field, n) => {
    expect(parseAssistantOutput(raw({ ...valid, [field]: items(n) }))).toEqual(mismatch(field));
  });

  it.each(LIST_FIELDS)("accepts a 200-character item in %s", (field) => {
    const value = withFirstItem(field, "y".repeat(200));
    expect(parseAssistantOutput(raw(value))).toEqual({ ok: true, value });
  });

  it.each(
    LIST_FIELDS.flatMap((field) => [
      [field, "empty", ""],
      [field, "only whitespace", "   "],
      [field, "201 characters", "y".repeat(201)],
    ]),
  )("rejects an item in %s that is %s", (field, _label, item) => {
    expect(parseAssistantOutput(raw(withFirstItem(field as ListField, item)))).toEqual(
      mismatch(`${field}.0`),
    );
  });

  it.each(LIST_FIELDS)("trims items in %s before checking their length", (field) => {
    const item = "y".repeat(200);
    expect(parseAssistantOutput(raw(withFirstItem(field, ` ${item}\t`)))).toEqual({
      ok: true,
      value: withFirstItem(field, item),
    });
  });
});

describe("AC6: removes control characters other than newline and tab from every string", () => {
  // Decision 4a: Unicode category Cc (C0, DEL, C1) minus \n and \t.
  it.each([
    ["NUL", "\u0000"],
    ["BEL", "\u0007"],
    ["backspace", "\b"],
    ["vertical tab", "\v"],
    ["form feed", "\f"],
    ["carriage return", "\r"],
    ["ESC", "\u001b"],
    ["unit separator", "\u001f"],
    ["DEL", "\u007f"],
    ["C1 next-line", "\u0085"],
    ["C1 CSI", "\u009b"],
  ])("removes %s from the blurb", (_label, char) => {
    expect(parseAssistantOutput(raw({ ...valid, blurb: `Strong${char} candidate.` }))).toEqual({
      ok: true,
      value: { ...valid, blurb: "Strong candidate." },
    });
  });

  it("removes only the ESC of an ANSI colour sequence", () => {
    const blurb = "\u001b[31mRed\u001b[0m flag";
    expect(parseAssistantOutput(raw({ ...valid, blurb }))).toEqual({
      ok: true,
      value: { ...valid, blurb: "[31mRed[0m flag" },
    });
  });

  it("turns CRLF line endings into LF", () => {
    expect(parseAssistantOutput(raw({ ...valid, blurb: "Line one.\r\nLine two." }))).toEqual({
      ok: true,
      value: { ...valid, blurb: "Line one.\nLine two." },
    });
  });

  it("keeps newlines and tabs inside a string", () => {
    const blurb = "Line one.\n\tLine two.";
    expect(parseAssistantOutput(raw({ ...valid, blurb }))).toEqual({
      ok: true,
      value: { ...valid, blurb },
    });
  });

  it.each(LIST_FIELDS)("removes control characters from items in %s", (field) => {
    expect(parseAssistantOutput(raw(withFirstItem(field, "\u0007Mock\u0000 interview")))).toEqual({
      ok: true,
      value: withFirstItem(field, "Mock interview"),
    });
  });

  // Decision 4a: invisible format characters (category Cf) are not control characters.
  it("keeps zero-width and bidi format characters", () => {
    const blurb = "Zero​width and ‮reversed";
    expect(parseAssistantOutput(raw({ ...valid, blurb }))).toEqual({
      ok: true,
      value: { ...valid, blurb },
    });
  });

  // Decision 2a: remove control characters, then trim, then check lengths.
  it("rejects a string made only of control characters and whitespace", () => {
    expect(parseAssistantOutput(raw({ ...valid, blurb: "\u0000 \u0007\r" }))).toEqual(
      mismatch("blurb"),
    );
    expect(parseAssistantOutput(raw(withFirstItem("gaps", "\u001b\u0000")))).toEqual(
      mismatch("gaps.0"),
    );
  });

  it("trims whitespace that control characters were hiding", () => {
    expect(parseAssistantOutput(raw({ ...valid, blurb: "\u0000 Hello. \u0007" }))).toEqual({
      ok: true,
      value: { ...valid, blurb: "Hello." },
    });
  });

  it("checks the length after removing control characters", () => {
    const blurb = "x".repeat(600);
    expect(parseAssistantOutput(raw({ ...valid, blurb: `${blurb}\u0000\u0000\u0000` }))).toEqual({
      ok: true,
      value: { ...valid, blurb },
    });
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
