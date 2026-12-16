import type { AssistantMode } from "@/lib/assistant/mode";
import type { AssistantPrompt } from "@/lib/assistant/prompt";
import type { AgentRun } from "./assistant-agent";

/**
 * Run the assistant once on the model its mode names (#68). Each runner is imported only when its
 * mode is in use, so a deployment with only a Gemini key never loads the Agent SDK, and one with
 * the assistant off loads neither.
 */
export async function runAssistantModel(
  prompt: AssistantPrompt,
  mode: Exclude<AssistantMode, "off">,
): Promise<AgentRun> {
  if (mode === "gemini") {
    const { runGeminiAssistant } = await import("./assistant-gemini");
    return runGeminiAssistant(prompt);
  }
  const { runAssistantAgent } = await import("./assistant-agent");
  return runAssistantAgent(prompt, mode);
}
