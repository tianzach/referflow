import { describe, expect, it } from "vitest";
import { parseFeedback, parseNote } from "./notes-input";

describe("AC1: a private note is 1–5,000 characters of trimmed text", () => {
  it("accepts a note and trims it", () => {
    expect(parseNote({ body: "  Strong systems background.  " })).toEqual({
      ok: true,
      value: { body: "Strong systems background." },
    });
  });

  it("allows 5,000 characters and refuses 5,001", () => {
    expect(parseNote({ body: "x".repeat(5000) }).ok).toBe(true);
    expect(parseNote({ body: "x".repeat(5001) })).toEqual({
      ok: false,
      error: { fieldErrors: { body: "Keep the note to 5,000 characters." } },
    });
  });

  it.each(["", "   \n  "])("refuses a blank note %j", (body) => {
    expect(parseNote({ body })).toEqual({
      ok: false,
      error: { fieldErrors: { body: "Write the note first." } },
    });
  });
});

describe("AC1: interview feedback has a round from 1 to 20, a title and a body", () => {
  const feedback = { round: "1", title: "Phone screen", body: "Clear answers on system design." };

  it("accepts feedback, trims the text and reads the round as a number", () => {
    expect(parseFeedback({ round: " 2 ", title: "  Onsite  ", body: "  Went well.  " })).toEqual({
      ok: true,
      value: { round: 2, title: "Onsite", body: "Went well." },
    });
  });

  it.each([
    ["1", 1],
    ["20", 20],
  ])("accepts round %j", (round, expected) => {
    const result = parseFeedback({ ...feedback, round });
    expect(result.ok && result.value.round).toBe(expected);
  });

  it.each(["0", "21", "1.5", "-1", "", "one", "1e1"])("refuses round %j", (round) => {
    expect(parseFeedback({ ...feedback, round })).toEqual({
      ok: false,
      error: { fieldErrors: { round: "Enter a round from 1 to 20." } },
    });
  });

  it("needs a title of up to 120 characters", () => {
    expect(parseFeedback({ ...feedback, title: "  " })).toEqual({
      ok: false,
      error: { fieldErrors: { title: "Give the round a title." } },
    });
    expect(parseFeedback({ ...feedback, title: "x".repeat(120) }).ok).toBe(true);
    expect(parseFeedback({ ...feedback, title: "x".repeat(121) })).toEqual({
      ok: false,
      error: { fieldErrors: { title: "Keep the title to 120 characters." } },
    });
  });

  it("needs a body of up to 5,000 characters", () => {
    expect(parseFeedback({ ...feedback, body: "" })).toEqual({
      ok: false,
      error: { fieldErrors: { body: "Write the feedback first." } },
    });
    expect(parseFeedback({ ...feedback, body: "x".repeat(5000) }).ok).toBe(true);
    expect(parseFeedback({ ...feedback, body: "x".repeat(5001) })).toEqual({
      ok: false,
      error: { fieldErrors: { body: "Keep the feedback to 5,000 characters." } },
    });
  });

  it("reports every invalid field at once", () => {
    expect(parseFeedback({ round: "0", title: "", body: "" })).toEqual({
      ok: false,
      error: {
        fieldErrors: {
          round: "Enter a round from 1 to 20.",
          title: "Give the round a title.",
          body: "Write the feedback first.",
        },
      },
    });
  });
});

describe("AC1: a CRLF line break counts as one character, as in the textarea", () => {
  // Browsers count a textarea's line break as one character for maxLength but submit it as CRLF.
  const fiveThousandAsTyped = `${"x".repeat(4998)}\r\ny`;

  it("accepts a note of 5,000 characters as typed, and stores LF line breaks", () => {
    expect(parseNote({ body: fiveThousandAsTyped })).toEqual({
      ok: true,
      value: { body: `${"x".repeat(4998)}\ny` },
    });
  });

  it("turns a lone CR into LF too", () => {
    expect(parseNote({ body: "First line\rSecond line" })).toEqual({
      ok: true,
      value: { body: "First line\nSecond line" },
    });
  });

  it("does the same for feedback", () => {
    expect(parseFeedback({ round: "1", title: "Onsite", body: fiveThousandAsTyped })).toEqual({
      ok: true,
      value: { round: 1, title: "Onsite", body: `${"x".repeat(4998)}\ny` },
    });
  });
});
