/**
 * How the assistant reaches a model, or that it is off (#50 AC3, #68 AC1).
 * - `api_key`: `ANTHROPIC_API_KEY` is set (a deployment that pays for its own Claude traffic).
 * - `local_login`: the developer's own Claude Code sign-in, for local development and the demo
 *   video only. It needs `ASSISTANT_LOCAL_LOGIN=1` and is never used in production.
 * - `gemini`: `GEMINI_API_KEY` is set and neither of the above applies, as on the live site. The
 *   run goes to Google's Gemini API instead of the Claude Agent SDK.
 * - `off`: none of these, so nothing imports or calls a model.
 */
export type ClaudeMode = "api_key" | "local_login";
export type AssistantMode = ClaudeMode | "gemini" | "off";

/** The model family named under an analysis (#68 AC4). */
export type AssistantAuthor = "Claude" | "Gemini";

const isSet = (value: string | undefined) => (value ?? "").trim() !== "";

export function assistantMode(env: Readonly<Record<string, string | undefined>>): AssistantMode {
  if (isSet(env.ANTHROPIC_API_KEY)) return "api_key";
  if (env.ASSISTANT_LOCAL_LOGIN === "1" && env.NODE_ENV !== "production") return "local_login";
  if (isSet(env.GEMINI_API_KEY)) return "gemini";
  return "off";
}

/** Who writes the analysis in this mode, or null when the assistant is off. */
export function assistantAuthor(mode: AssistantMode): AssistantAuthor | null {
  if (mode === "off") return null;
  return mode === "gemini" ? "Gemini" : "Claude";
}
