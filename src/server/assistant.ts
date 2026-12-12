import { canUseAssistant, type SessionUser } from "@/lib/auth/policy";
import { ASSISTANT_RUN_LIMIT, checkSignInRate, type RateCheck } from "@/lib/auth/rate-limit";
import { parseAssistantInput, type AssistantFieldErrors } from "@/lib/assistant/input";
import { assistantMode, type AssistantMode } from "@/lib/assistant/mode";
import { parseAssistantOutput, type AssistantOutput } from "@/lib/assistant/output";
import { buildAssistantPrompt, type AssistantPrompt } from "@/lib/assistant/prompt";
import { db } from "@/lib/db";
import type { AgentRun } from "./assistant-agent";

/** Runs the agent once. The real one is `runAssistantAgent`; tests pass a fake. */
export type AgentRunner = (
  prompt: AssistantPrompt,
  mode: Exclude<AssistantMode, "off">,
) => Promise<AgentRun>;

export type AnalyzeOutcome =
  | { ok: true; value: AssistantOutput }
  | { ok: false; error: "INVALID_INPUT"; fieldErrors: AssistantFieldErrors }
  | { ok: false; error: "RATE_LIMITED"; retryAt: Date }
  | { ok: false; error: "FORBIDDEN" | "OFF" | "AGENT_FAILED" | "INVALID_OUTPUT" };

type Dependencies = { mode?: AssistantMode; runAgent?: AgentRunner; now?: () => Date };

const runWithSdk: AgentRunner = async (prompt, mode) => {
  const { runAssistantAgent } = await import("./assistant-agent");
  return runAssistantAgent(prompt, mode);
};

/**
 * AC4: log this run unless the candidate already has 5 in the last hour. A transaction-scoped
 * advisory lock per candidate makes parallel runs wait for each other, so each one's count sees
 * the runs logged before it.
 */
function reserveRun(userId: string, now: Date): Promise<RateCheck> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('assistant'), hashtext(${userId}))`;
    const since = new Date(now.getTime() - ASSISTANT_RUN_LIMIT.windowMs);
    const runs = await tx.assistantRun.findMany({
      where: { userId, createdAt: { gt: since } },
      select: { createdAt: true },
    });
    const rate = checkSignInRate(
      runs.map((run) => run.createdAt),
      now,
      ASSISTANT_RUN_LIMIT,
    );
    if (rate.ok) await tx.assistantRun.create({ data: { userId, createdAt: now } });
    return rate;
  });
}

/** The agent hands over structured output (an object) or, failing that, its text. */
function validate(output: unknown) {
  if (typeof output === "string") return parseAssistantOutput(output);
  if (typeof output === "object" && output !== null) {
    return parseAssistantOutput(JSON.stringify(output));
  }
  return { ok: false as const, error: "INVALID_JSON" as const };
}

/**
 * The AI referral assistant (#50): policy → availability → input → rate limit → agent → output
 * validation. Model output is untrusted: only a validated analysis leaves this function, and
 * failures carry error codes, never model text.
 */
export async function analyzeForCandidate(
  candidate: SessionUser,
  rawInput: unknown,
  {
    mode = assistantMode(process.env),
    runAgent = runWithSdk,
    now = () => new Date(),
  }: Dependencies = {},
): Promise<AnalyzeOutcome> {
  if (!canUseAssistant(candidate).ok) return { ok: false, error: "FORBIDDEN" };
  if (mode === "off") return { ok: false, error: "OFF" };

  const input = parseAssistantInput(rawInput);
  if (!input.ok) {
    return { ok: false, error: "INVALID_INPUT", fieldErrors: input.error.fieldErrors };
  }

  const rate = await reserveRun(candidate.id, now());
  if (!rate.ok) return rate;

  const run = await runAgent(buildAssistantPrompt(input.value), mode);
  if (!run.ok) return { ok: false, error: "AGENT_FAILED" };

  const output = validate(run.output);
  if (!output.ok) {
    // Error codes and field paths only: safe to log (see parseAssistantOutput).
    console.warn(
      `assistant: invalid output (${output.error}${"issues" in output ? `: ${output.issues.join(", ")}` : ""})`,
    );
    return { ok: false, error: "INVALID_OUTPUT" };
  }
  return { ok: true, value: output.value };
}
