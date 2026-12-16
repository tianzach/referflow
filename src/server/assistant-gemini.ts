import { z } from "zod";
import { ASSISTANT_OUTPUT_JSON_SCHEMA, type AssistantPrompt } from "@/lib/assistant/prompt";
import type { AgentRun } from "./assistant-agent";

/**
 * Tried in this order (#68 AC3). Flash-Lite answers in a few seconds when it has capacity and
 * says "high demand" (503) within about a second when it doesn't. Flash is slower (7 to 45 s in
 * our tests on Dec 15) but answered every time.
 */
export const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash"] as const;

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
/** The same limit as the agent (#50 AC5), across all the models tried. */
const TIMEOUT_MS = 60_000;
/** Statuses that mean this model is busy or down right now, so the next one is worth a try. */
const TRY_NEXT = new Set([429, 500, 502, 503, 504]);

const FAILED: AgentRun = { ok: false, error: "AGENT_FAILED" };

/** The part of a `generateContent` reply the run reads. The reply is external input (Zod). */
const replySchema = z.object({
  candidates: z
    .array(
      z.object({
        finishReason: z.string().optional(),
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional(), thought: z.boolean().optional() }))
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

type Options = {
  apiKey?: string;
  models?: readonly string[];
  timeoutMs?: number;
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
};

/**
 * The same request the agent gets (#68 AC2): the fixed system prompt, the tagged user message
 * and the output JSON Schema. No tools are declared, so injected text has nothing to call.
 */
function requestBody(prompt: AssistantPrompt) {
  return {
    systemInstruction: { parts: [{ text: prompt.system }] },
    contents: [{ role: "user", parts: [{ text: prompt.user }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: ASSISTANT_OUTPUT_JSON_SCHEMA,
      maxOutputTokens: 8192,
      thinkingConfig: { thinkingLevel: "low" },
    },
  };
}

/** The answer text, or null unless the model finished normally with some non-thought text. */
function answerText(model: string, body: unknown): string | null {
  const reply = replySchema.safeParse(body);
  const candidate = reply.success ? reply.data.candidates?.[0] : undefined;
  if (candidate?.finishReason !== "STOP") {
    // Google's finish reason is an enum such as SAFETY or MAX_TOKENS: safe to log.
    const reason = reply.success
      ? (candidate?.finishReason ?? "no candidate")
      : "an unreadable reply";
    console.warn(`assistant: ${model} finished with ${reason}`);
    return null;
  }
  const text = (candidate.content?.parts ?? [])
    .filter((part) => part.thought !== true)
    .map((part) => part.text ?? "")
    .join("");
  if (text === "") {
    console.warn(`assistant: ${model} answered with no text`);
    return null;
  }
  return text;
}

/**
 * Run the referral assistant once on Google's Gemini API (#68), for deployments without an
 * Anthropic key. Models are tried in order while they report being busy, all within one time
 * limit. The caller validates the answer as it does the agent's. Logs carry model names, HTTP
 * statuses and error names only: replies can quote the user's text, so they are never logged.
 */
export async function runGeminiAssistant(
  prompt: AssistantPrompt,
  {
    apiKey = process.env.GEMINI_API_KEY ?? "",
    models = GEMINI_MODELS,
    timeoutMs = TIMEOUT_MS,
    fetchImpl = fetch,
  }: Options = {},
): Promise<AgentRun> {
  if (apiKey.trim() === "") return FAILED;
  const signal = AbortSignal.timeout(timeoutMs);
  const body = JSON.stringify(requestBody(prompt));

  for (const model of models) {
    let response: Response;
    try {
      response = await fetchImpl(`${ENDPOINT}/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body,
        signal,
      });
    } catch (error) {
      if (signal.aborted) {
        console.warn(`assistant: Gemini ran past ${timeoutMs} ms`);
        return FAILED;
      }
      console.warn(
        `assistant: ${model} request failed (${error instanceof Error ? error.name : "unknown"})`,
      );
      continue;
    }

    if (TRY_NEXT.has(response.status)) {
      console.warn(`assistant: ${model} returned ${response.status}`);
      continue;
    }
    if (!response.ok) {
      console.warn(`assistant: ${model} returned ${response.status}`);
      return FAILED;
    }

    let reply: unknown;
    try {
      reply = await response.json();
    } catch (error) {
      console.warn(
        `assistant: ${model} reply unreadable (${error instanceof Error ? error.name : "unknown"})`,
      );
      return FAILED;
    }
    const text = answerText(model, reply);
    return text === null ? FAILED : { ok: true, output: text };
  }

  console.warn("assistant: no Gemini model answered");
  return FAILED;
}
