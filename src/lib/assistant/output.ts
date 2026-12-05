import { z } from "zod";

/** The JSON analysis the AI referral assistant returns (PRD user story 3). */
export const assistantOutputSchema = z.object({
  matchScore: z.number(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  blurb: z.string(),
  prepChecklist: z.array(z.string()),
});

export type AssistantOutput = z.infer<typeof assistantOutputSchema>;

export type ParseAssistantOutputResult = { ok: true; value: AssistantOutput };

/** Model output is untrusted input: parse and validate it before it reaches the UI or the DB. */
export function parseAssistantOutput(raw: string): ParseAssistantOutputResult {
  return { ok: true, value: assistantOutputSchema.parse(JSON.parse(raw)) };
}
