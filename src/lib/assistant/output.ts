import { z } from "zod";

/** The JSON analysis the AI referral assistant returns (PRD user story 3). */
export const assistantOutputSchema = z.object({
  matchScore: z.int().min(0).max(100),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  blurb: z.string(),
  prepChecklist: z.array(z.string()),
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
