import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Options, SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import { ASSISTANT_OUTPUT_JSON_SCHEMA } from "@/lib/assistant/prompt";
import { ASSISTANT_MODEL, runAssistantAgent } from "./assistant-agent";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@anthropic-ai/claude-agent-sdk", () => ({ query }));

const PROMPT = { system: "SYSTEM PROMPT", user: "<job_description>\nJD\n</job_description>" };
const ANALYSIS = {
  matchScore: 70,
  strengths: ["a"],
  gaps: [],
  blurb: "b",
  prepChecklist: ["1", "2", "3"],
};

/** A fake `query()` that yields the given messages, the way the SDK streams them. */
function yields(...messages: Partial<SDKMessage>[]) {
  return async function* () {
    for (const message of messages) yield message;
  };
}

const success = (fields: Record<string, unknown>) => ({
  type: "result",
  subtype: "success",
  is_error: false,
  result: "",
  ...fields,
});

/** The options of the one `query()` call. */
function optionsOfCall(): Options {
  expect(query).toHaveBeenCalledTimes(1);
  return query.mock.calls[0][0].options as Options;
}

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://secret@db/referflow");
  vi.stubEnv("AUTH_SECRET", "auth-secret-value");
  vi.stubEnv("DEMO_PASSWORD", "demo-password-value");
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-test-key");
  query.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("AC5: the agent runs with no tools, no settings and hard limits", () => {
  it("sends the user message as the prompt and the system prompt as a custom prompt", async () => {
    query.mockImplementation(yields(success({ structured_output: ANALYSIS })));

    await runAssistantAgent(PROMPT, "api_key");

    expect(query.mock.calls[0][0].prompt).toBe(PROMPT.user);
    expect(optionsOfCall().systemPrompt).toBe(PROMPT.system);
  });

  it("turns off every built-in tool, filesystem setting and saved session", async () => {
    query.mockImplementation(yields(success({ structured_output: ANALYSIS })));

    await runAssistantAgent(PROMPT, "api_key");

    expect(optionsOfCall()).toMatchObject({
      tools: [],
      allowedTools: [],
      settingSources: [],
      permissionMode: "dontAsk",
      persistSession: false,
    });
  });

  it("runs in an empty temporary directory, not the app's own", async () => {
    query.mockImplementation(yields(success({ structured_output: ANALYSIS })));

    await runAssistantAgent(PROMPT, "api_key");

    const { cwd } = optionsOfCall();
    expect(cwd).toBeDefined();
    expect(path.resolve(cwd ?? "")).not.toBe(process.cwd());
    expect(path.resolve(cwd ?? "").startsWith(path.resolve(os.tmpdir()))).toBe(true);
  });

  it("asks for the JSON schema the validator checks, with the model and limits", async () => {
    query.mockImplementation(yields(success({ structured_output: ANALYSIS })));

    await runAssistantAgent(PROMPT, "api_key");

    const options = optionsOfCall();
    expect(options.outputFormat).toEqual({
      type: "json_schema",
      schema: ASSISTANT_OUTPUT_JSON_SCHEMA,
    });
    expect(options.model).toBe(ASSISTANT_MODEL);
    expect(options.maxTurns).toBeGreaterThanOrEqual(1);
    expect(options.maxTurns).toBeLessThanOrEqual(3);
    expect(options.maxBudgetUsd).toBeGreaterThan(0);
    expect(options.maxBudgetUsd).toBeLessThanOrEqual(1);
    expect(options.abortController).toBeInstanceOf(AbortController);
  });

  it("gives the agent process the API key but none of the app's secrets", async () => {
    query.mockImplementation(yields(success({ structured_output: ANALYSIS })));

    await runAssistantAgent(PROMPT, "api_key");

    const env = optionsOfCall().env ?? {};
    expect(env.ANTHROPIC_API_KEY).toBe("sk-test-key");
    expect(Object.values(env)).not.toContain("postgresql://secret@db/referflow");
    expect(Object.values(env)).not.toContain("auth-secret-value");
    expect(Object.values(env)).not.toContain("demo-password-value");
  });

  it("passes no API key in local sign-in mode, so the developer's own sign-in is used", async () => {
    query.mockImplementation(yields(success({ structured_output: ANALYSIS })));

    await runAssistantAgent(PROMPT, "local_login");

    const env = optionsOfCall().env ?? {};
    expect(env).not.toHaveProperty("ANTHROPIC_API_KEY");
    expect(Object.values(env)).not.toContain("auth-secret-value");
  });
});

describe("AC5: the run returns the agent's output or an error code, never its text", () => {
  it("returns the structured output", async () => {
    query.mockImplementation(yields({ type: "system" }, success({ structured_output: ANALYSIS })));

    expect(await runAssistantAgent(PROMPT, "api_key")).toEqual({ ok: true, output: ANALYSIS });
  });

  it("falls back to the result text when there is no structured output", async () => {
    query.mockImplementation(yields(success({ result: JSON.stringify(ANALYSIS) })));

    expect(await runAssistantAgent(PROMPT, "api_key")).toEqual({
      ok: true,
      output: JSON.stringify(ANALYSIS),
    });
  });

  it.each([
    "error_max_turns",
    "error_max_budget_usd",
    "error_during_execution",
    "error_max_structured_output_retries",
  ])("returns AGENT_FAILED for a %s result", async (subtype) => {
    query.mockImplementation(
      yields({
        type: "result",
        subtype,
        is_error: true,
        errors: ["model text that must not leak"],
      } as never),
    );

    expect(await runAssistantAgent(PROMPT, "api_key")).toEqual({
      ok: false,
      error: "AGENT_FAILED",
    });
  });

  it("returns AGENT_FAILED for a success result flagged as an error", async () => {
    query.mockImplementation(yields(success({ is_error: true, result: "API Error: 401" })));

    expect(await runAssistantAgent(PROMPT, "api_key")).toEqual({
      ok: false,
      error: "AGENT_FAILED",
    });
  });

  it("returns AGENT_FAILED when the stream ends without a result", async () => {
    query.mockImplementation(yields({ type: "system" }));

    expect(await runAssistantAgent(PROMPT, "api_key")).toEqual({
      ok: false,
      error: "AGENT_FAILED",
    });
  });

  it("returns AGENT_FAILED when the SDK throws", async () => {
    query.mockImplementation(async function* () {
      throw new Error("spawn failed: the model said something private");
    });

    expect(await runAssistantAgent(PROMPT, "api_key")).toEqual({
      ok: false,
      error: "AGENT_FAILED",
    });
  });

  it("aborts a run that takes longer than the time limit", async () => {
    let aborted = false;
    query.mockImplementation(({ options }: { options: Options }) =>
      (async function* () {
        await new Promise<void>((resolve) => {
          options.abortController?.signal.addEventListener("abort", () => {
            aborted = true;
            resolve();
          });
        });
        throw new Error("aborted");
      })(),
    );

    expect(await runAssistantAgent(PROMPT, "api_key", { timeoutMs: 20 })).toEqual({
      ok: false,
      error: "AGENT_FAILED",
    });
    expect(aborted).toBe(true);
  });
});
