import { z } from "zod";

/** Unicode control characters (C0, DEL, C1: category Cc) except `\n` and `\t` (AC6, decision 4a). */
const CONTROL_CHARS = /(?![\n\t])\p{Cc}/gu;

function stripControlChars(text: string): string {
  return text.replace(CONTROL_CHARS, "");
}

/**
 * Model text, cleaned in this order (decision 2a): control characters removed (AC6), then trimmed,
 * then checked to be 1 to `maxLength` characters (AC5).
 */
function cleanText(maxLength: number) {
  return z.string().overwrite(stripControlChars).trim().min(1).max(maxLength);
}

/** One entry of `strengths`, `gaps` or `prepChecklist`. */
const listItem = cleanText(200);

/** The JSON analysis the AI referral assistant returns (PRD user story 3). */
export const assistantOutputSchema = z.object({
  matchScore: z.int().min(0).max(100),
  strengths: z.array(listItem).max(5),
  gaps: z.array(listItem).max(5),
  blurb: cleanText(600),
  prepChecklist: z.array(listItem).min(3).max(10),
});

export type AssistantOutput = z.infer<typeof assistantOutputSchema>;

export type AssistantOutputError = "INVALID_JSON" | "SCHEMA_MISMATCH";

/** Failures carry only an error code and field paths, never model text, so they are safe to log. */
export type ParseAssistantOutputResult =
  | { ok: true; value: AssistantOutput }
  | { ok: false; error: "INVALID_JSON" }
  | { ok: false; error: "SCHEMA_MISMATCH"; issues: string[] };

/** `["prepChecklist", 2]` → `"prepChecklist.2"`; the empty path is `"(root)"` (decision 3a). */
function pathOf(path: readonly PropertyKey[]): string {
  return path.length === 0 ? "(root)" : path.map(String).join(".");
}

const FENCE = "```";

/**
 * Unwraps output that is one ```json or bare ``` block from start to end (decision 1a). Anything
 * else comes back unchanged, so prose around a fence still fails `JSON.parse`. Plain string checks
 * rather than a backtracking regex, because the input is untrusted.
 */
function unfence(raw: string): string {
  const text = raw.trim();
  if (!text.startsWith(FENCE) || !text.endsWith(FENCE)) return text;
  return text.slice(FENCE.length, -FENCE.length).replace(/^json/i, "");
}

/** Model output is untrusted input: parse and validate it before it reaches the UI or the DB. */
export function parseAssistantOutput(raw: string): ParseAssistantOutputResult {
  let json: unknown;
  try {
    json = JSON.parse(unfence(raw));
  } catch {
    // The SyntaxError message quotes the input, so it must not travel with the result (AC7).
    return { ok: false, error: "INVALID_JSON" };
  }

  const result = assistantOutputSchema.safeParse(json);
  if (!result.success) {
    return {
      ok: false,
      error: "SCHEMA_MISMATCH",
      issues: result.error.issues.map((issue) => pathOf(issue.path)),
    };
  }
  return { ok: true, value: result.data };
}
