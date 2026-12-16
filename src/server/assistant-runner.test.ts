import { beforeEach, describe, expect, it, vi } from "vitest";
import { runAssistantModel } from "./assistant-runner";

const { runAssistantAgent, runGeminiAssistant } = vi.hoisted(() => ({
  runAssistantAgent: vi.fn(),
  runGeminiAssistant: vi.fn(),
}));
vi.mock("./assistant-agent", () => ({ runAssistantAgent }));
vi.mock("./assistant-gemini", () => ({ runGeminiAssistant }));

const PROMPT = { system: "SYSTEM", user: "USER" };
const RUN = { ok: true as const, output: "{}" };

beforeEach(() => {
  runAssistantAgent.mockReset().mockResolvedValue(RUN);
  runGeminiAssistant.mockReset().mockResolvedValue(RUN);
});

describe("#68: each mode runs the assistant on its own model", () => {
  it("runs Gemini in gemini mode, without the Claude agent", async () => {
    expect(await runAssistantModel(PROMPT, "gemini")).toBe(RUN);
    expect(runGeminiAssistant).toHaveBeenCalledWith(PROMPT);
    expect(runAssistantAgent).not.toHaveBeenCalled();
  });

  it.each(["api_key", "local_login"] as const)(
    "runs the Claude agent in %s mode, without Gemini",
    async (mode) => {
      expect(await runAssistantModel(PROMPT, mode)).toBe(RUN);
      expect(runAssistantAgent).toHaveBeenCalledWith(PROMPT, mode);
      expect(runGeminiAssistant).not.toHaveBeenCalled();
    },
  );
});
