import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ASSISTANT_OUTPUT_JSON_SCHEMA } from "@/lib/assistant/prompt";
import { GEMINI_MODELS, runGeminiAssistant } from "./assistant-gemini";

const PROMPT = { system: "SYSTEM PROMPT", user: "<job_description>\nJD TEXT\n</job_description>" };
const ANSWER = '{"matchScore":70}';
const KEY = "gemini-test-key";
const MODELS = ["model-a", "model-b"] as const;
const FAILED = { ok: false, error: "AGENT_FAILED" };

/** A Gemini `generateContent` reply with the given candidate. */
function reply(candidate: unknown, status = 200) {
  return new Response(JSON.stringify({ candidates: [candidate] }), { status });
}
const answer = (text = ANSWER) => reply({ finishReason: "STOP", content: { parts: [{ text }] } });
const busy = (status: number) => new Response('{"error":{"message":"model text"}}', { status });

type Call = [string, RequestInit];
const fetchImpl = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const run = (overrides: Parameters<typeof runGeminiAssistant>[1] = {}) =>
  runGeminiAssistant(PROMPT, { apiKey: KEY, models: MODELS, fetchImpl, ...overrides });
const calls = () => fetchImpl.mock.calls as Call[];
const bodyOf = (call: Call) => JSON.parse(String(call[1].body));

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  fetchImpl.mockReset();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

/** Nothing the user sent or the model wrote may reach the logs (#68 AC2). */
function expectCleanLogs() {
  const logged = warn.mock.calls.flat().join(" ");
  expect(logged).not.toContain("JD TEXT");
  expect(logged).not.toContain("SYSTEM PROMPT");
  expect(logged).not.toContain("model text");
  expect(logged).not.toContain(KEY);
}

describe("#68 AC2: a Gemini run sends the agent's prompt and schema, with no tools", () => {
  it("tries the fast model first, then the steadier one", () => {
    expect(GEMINI_MODELS).toEqual(["gemini-3.5-flash-lite", "gemini-3.5-flash"]);
  });

  it("posts to the first model's generateContent with the key in a header, not the URL", async () => {
    fetchImpl.mockResolvedValue(answer());

    await run();

    expect(calls()).toHaveLength(1);
    const [url, init] = calls()[0];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/model-a:generateContent",
    );
    expect(url).not.toContain(KEY);
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "content-type": "application/json", "x-goog-api-key": KEY });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("sends the system prompt, the user message and the output schema, and no tools", async () => {
    fetchImpl.mockResolvedValue(answer());

    await run();

    const body = bodyOf(calls()[0]);
    expect(body.systemInstruction).toEqual({ parts: [{ text: PROMPT.system }] });
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: PROMPT.user }] }]);
    expect(body.generationConfig).toMatchObject({
      responseMimeType: "application/json",
      responseJsonSchema: ASSISTANT_OUTPUT_JSON_SCHEMA,
    });
    expect(body).not.toHaveProperty("tools");
    expect(body).not.toHaveProperty("toolConfig");
  });

  it("returns the answer text for the caller to validate, without thought parts", async () => {
    fetchImpl.mockResolvedValue(
      reply({
        finishReason: "STOP",
        content: { parts: [{ text: "thinking out loud", thought: true }, { text: ANSWER }] },
      }),
    );

    expect(await run()).toEqual({ ok: true, output: ANSWER });
  });

  it("joins an answer split over several parts", async () => {
    fetchImpl.mockResolvedValue(
      reply({
        finishReason: "STOP",
        content: { parts: [{ text: '{"match' }, { text: 'Score":70}' }] },
      }),
    );

    expect(await run()).toEqual({ ok: true, output: ANSWER });
  });

  it("reads the key from GEMINI_API_KEY by default", async () => {
    vi.stubEnv("GEMINI_API_KEY", "key-from-env");
    fetchImpl.mockResolvedValue(answer());

    await runGeminiAssistant(PROMPT, { models: MODELS, fetchImpl });

    expect(calls()[0][1].headers).toMatchObject({ "x-goog-api-key": "key-from-env" });
    vi.unstubAllEnvs();
  });

  it("returns AGENT_FAILED without a request when no key is set", async () => {
    expect(await run({ apiKey: " " })).toEqual(FAILED);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("#68 AC3: a busy model falls back to the next, within the time limit", () => {
  it.each([429, 500, 502, 503, 504])("tries the next model after a %i", async (status) => {
    fetchImpl.mockResolvedValueOnce(busy(status)).mockResolvedValueOnce(answer());

    expect(await run()).toEqual({ ok: true, output: ANSWER });
    expect(calls().map(([url]) => url.split("/models/")[1])).toEqual([
      "model-a:generateContent",
      "model-b:generateContent",
    ]);
    expectCleanLogs();
  });

  it("tries the next model when the request itself fails", async () => {
    fetchImpl.mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(answer());

    expect(await run()).toEqual({ ok: true, output: ANSWER });
    expect(calls()).toHaveLength(2);
  });

  it("returns AGENT_FAILED when every model is busy", async () => {
    fetchImpl.mockImplementation(async () => busy(503));

    expect(await run()).toEqual(FAILED);
    expect(calls()).toHaveLength(2);
    expectCleanLogs();
  });

  it.each([400, 401, 403, 404])(
    "returns AGENT_FAILED on a %i without trying another model",
    async (status) => {
      fetchImpl.mockResolvedValue(busy(status));

      expect(await run()).toEqual(FAILED);
      expect(calls()).toHaveLength(1);
      expectCleanLogs();
    },
  );

  it("returns AGENT_FAILED at the time limit and tries no other model", async () => {
    fetchImpl.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener("abort", () => reject(init.signal?.reason)),
        ),
    );

    expect(await run({ timeoutMs: 20 })).toEqual(FAILED);
    expect(calls()).toHaveLength(1);
  });
});

describe("#68 AC3: an answer that isn't a finished text returns AGENT_FAILED", () => {
  it.each(["SAFETY", "MAX_TOKENS", "RECITATION", "OTHER"])(
    "for a %s finish, without trying another model",
    async (finishReason) => {
      fetchImpl.mockResolvedValue(
        reply({ finishReason, content: { parts: [{ text: "model text" }] } }),
      );

      expect(await run()).toEqual(FAILED);
      expect(calls()).toHaveLength(1);
      expectCleanLogs();
    },
  );

  it.each([
    ["no candidates", new Response("{}", { status: 200 })],
    ["no text parts", reply({ finishReason: "STOP", content: { parts: [] } })],
    [
      "only thought parts",
      reply({ finishReason: "STOP", content: { parts: [{ text: "x", thought: true }] } }),
    ],
    ["a body that isn't JSON", new Response("model text", { status: 200 })],
    ["a body of the wrong shape", new Response('{"candidates":"model text"}', { status: 200 })],
  ])("for %s", async (_label, response) => {
    fetchImpl.mockResolvedValue(response);

    expect(await run()).toEqual(FAILED);
    expectCleanLogs();
  });
});
