import { z } from "zod";

const JOB_DESCRIPTION_SHORT = "Paste the job description, at least 50 characters.";
const BACKGROUND_SHORT = "Describe your background in at least 50 characters.";

/**
 * What the candidate gives the assistant (#50 AC1). The job description has the request form's
 * limits; the background is pasted text, never a link, so nothing is fetched (A10).
 */
const assistantInputSchema = z.object({
  jobDescription: z
    .string(JOB_DESCRIPTION_SHORT)
    .trim()
    .min(50, JOB_DESCRIPTION_SHORT)
    .max(20_000, "Use at most 20,000 characters."),
  background: z
    .string(BACKGROUND_SHORT)
    .trim()
    .min(50, BACKGROUND_SHORT)
    .max(8_000, "Use at most 8,000 characters."),
});

export type AssistantInput = z.infer<typeof assistantInputSchema>;
export type AssistantFieldErrors = Partial<Record<keyof AssistantInput, string>>;
export type AssistantInputResult =
  { ok: true; value: AssistantInput } | { ok: false; error: { fieldErrors: AssistantFieldErrors } };

const FIELDS = Object.keys(assistantInputSchema.shape) as (keyof AssistantInput)[];

/** AC1: validate the assistant's input; on failure, one message per invalid field. */
export function parseAssistantInput(input: unknown): AssistantInputResult {
  const parsed = assistantInputSchema.safeParse(input);
  if (parsed.success) return { ok: true, value: parsed.data };
  const fieldErrors: AssistantFieldErrors = {};
  for (const field of FIELDS) {
    const issue = parsed.error.issues.find((candidate) => candidate.path[0] === field);
    if (issue) fieldErrors[field] = issue.message;
  }
  if (Object.keys(fieldErrors).length === 0) {
    fieldErrors.jobDescription = JOB_DESCRIPTION_SHORT;
    fieldErrors.background = BACKGROUND_SHORT;
  }
  return { ok: false, error: { fieldErrors } };
}
