import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Options } from "@anthropic-ai/claude-agent-sdk";
import type { AssistantMode } from "@/lib/assistant/mode";
import { ASSISTANT_OUTPUT_JSON_SCHEMA, type AssistantPrompt } from "@/lib/assistant/prompt";

/** The model the assistant runs on. */
export const ASSISTANT_MODEL = "claude-opus-5-5";

/** A run that takes longer is aborted (#50 AC5). */
const TIMEOUT_MS = 60_000;
/** One answer, plus room for the SDK to retry once if it doesn't fit the schema. */
const MAX_TURNS = 3;
/** Hard ceiling on one run's estimated spend. */
const MAX_BUDGET_USD = 0.5;

export type AgentRun = { ok: true; output: unknown } | { ok: false; error: "AGENT_FAILED" };

const FAILED: AgentRun = { ok: false, error: "AGENT_FAILED" };

/**
 * What the Claude Code process needs to start, and nothing else: none of the app's secrets
 * (database URL, AUTH_SECRET, demo password) reach it (A05). With `local_login` there is no key,
 * so the process uses the developer's own Claude Code sign-in from their home directory.
 */
function agentEnv(mode: Exclude<AssistantMode, "off">): Record<string, string | undefined> {
  const { PATH, HOME, USER, LOGNAME, TMPDIR, LANG } = process.env;
  return {
    PATH,
    HOME,
    USER,
    LOGNAME,
    TMPDIR,
    LANG,
    CLAUDE_AGENT_SDK_CLIENT_APP: "referflow/0.1",
    ...(mode === "api_key" && { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY }),
  };
}

/**
 * Run the referral assistant once with the Claude Agent SDK (#50 AC5). The agent gets no tools,
 * loads no settings, CLAUDE.md or hooks, works in an empty temporary directory and saves no
 * session, so text injected through the job description has nothing to act with. It answers
 * with structured output for `ASSISTANT_OUTPUT_JSON_SCHEMA`, which the caller still validates.
 * Failures return only an error code: SDK errors can quote model text, so they are not logged.
 */
export async function runAssistantAgent(
  prompt: AssistantPrompt,
  mode: Exclude<AssistantMode, "off">,
  { timeoutMs = TIMEOUT_MS }: { timeoutMs?: number } = {},
): Promise<AgentRun> {
  const abortController = new AbortController();
  const timer = setTimeout(() => abortController.abort(), timeoutMs);
  const cwd = await mkdtemp(path.join(os.tmpdir(), "referflow-assistant-"));
  try {
    // Imported here, so a deployment with the assistant off never loads the SDK.
    const { query } = await import("@anthropic-ai/claude-agent-sdk");
    const options: Options = {
      model: ASSISTANT_MODEL,
      effort: "medium",
      systemPrompt: prompt.system,
      tools: [],
      allowedTools: [],
      settingSources: [],
      permissionMode: "dontAsk",
      persistSession: false,
      outputFormat: { type: "json_schema", schema: ASSISTANT_OUTPUT_JSON_SCHEMA },
      maxTurns: MAX_TURNS,
      maxBudgetUsd: MAX_BUDGET_USD,
      cwd,
      abortController,
      env: agentEnv(mode),
    };
    for await (const message of query({ prompt: prompt.user, options })) {
      if (message.type !== "result") continue;
      if (message.subtype !== "success" || message.is_error) {
        console.warn(`assistant: run ended with ${message.subtype}`);
        return FAILED;
      }
      return { ok: true, output: message.structured_output ?? message.result };
    }
    console.warn("assistant: run ended without a result");
    return FAILED;
  } catch (error) {
    console.warn(`assistant: run failed (${error instanceof Error ? error.name : "unknown"})`);
    return FAILED;
  } finally {
    clearTimeout(timer);
    await rm(cwd, { recursive: true, force: true });
  }
}
