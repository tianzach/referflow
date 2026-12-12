/**
 * How the assistant reaches Claude, or that it is off (#50 AC3).
 * - `api_key`: `ANTHROPIC_API_KEY` is set (a deployment that pays for its own traffic).
 * - `local_login`: the developer's own Claude Code sign-in, for local development and the demo
 *   video only. It needs `ASSISTANT_LOCAL_LOGIN=1` and is never used in production.
 * - `off`: neither, so nothing imports or calls the Agent SDK.
 */
export type AssistantMode = "api_key" | "local_login" | "off";

export function assistantMode(env: Readonly<Record<string, string | undefined>>): AssistantMode {
  if ((env.ANTHROPIC_API_KEY ?? "").trim() !== "") return "api_key";
  if (env.ASSISTANT_LOCAL_LOGIN === "1" && env.NODE_ENV !== "production") return "local_login";
  return "off";
}
