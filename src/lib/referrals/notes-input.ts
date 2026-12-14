import { z } from "zod";

export type NoteForm = { body: string };
export type NoteInput = { body: string };
export type NoteResult =
  | { ok: true; value: NoteInput }
  | { ok: false; error: { fieldErrors: Partial<Record<keyof NoteForm, string>> } };

export type FeedbackForm = { round: string; title: string; body: string };
export type FeedbackInput = { round: number; title: string; body: string };
export type FeedbackFieldErrors = Partial<Record<keyof FeedbackForm, string>>;
export type FeedbackResult =
  { ok: true; value: FeedbackInput } | { ok: false; error: { fieldErrors: FeedbackFieldErrors } };

/**
 * A required, trimmed text field with one message when blank and one when too long. Line breaks
 * become LF first: browsers count a textarea's line break as one character for maxLength but
 * submit it as CRLF, so the limit here matches what the referrer could type.
 */
function text(max: number, blank: string, tooLong: string) {
  return z
    .string()
    .transform((value) => value.replace(/\r\n?/g, "\n"))
    .pipe(z.string().trim().min(1, blank).max(max, tooLong));
}

const noteBody = text(5000, "Write the note first.", "Keep the note to 5,000 characters.");

const ROUND_RANGE = "Enter a round from 1 to 20.";
const round = z
  .string()
  .trim()
  .regex(/^\d+$/, ROUND_RANGE)
  .transform(Number)
  .pipe(z.number().min(1, ROUND_RANGE).max(20, ROUND_RANGE));
const title = text(120, "Give the round a title.", "Keep the title to 120 characters.");
const feedbackBody = text(
  5000,
  "Write the feedback first.",
  "Keep the feedback to 5,000 characters.",
);

/** #36 AC1: validate a private note. */
export function parseNote(form: NoteForm): NoteResult {
  const body = noteBody.safeParse(form.body);
  if (!body.success)
    return { ok: false, error: { fieldErrors: { body: body.error.issues[0].message } } };
  return { ok: true, value: { body: body.data } };
}

/** #36 AC1: validate interview feedback; on failure, one message per invalid field. */
export function parseFeedback(form: FeedbackForm): FeedbackResult {
  const parsedRound = round.safeParse(form.round);
  const parsedTitle = title.safeParse(form.title);
  const parsedBody = feedbackBody.safeParse(form.body);

  const fieldErrors: FeedbackFieldErrors = {};
  if (!parsedRound.success) fieldErrors.round = parsedRound.error.issues[0].message;
  if (!parsedTitle.success) fieldErrors.title = parsedTitle.error.issues[0].message;
  if (!parsedBody.success) fieldErrors.body = parsedBody.error.issues[0].message;

  if (!parsedRound.success || !parsedTitle.success || !parsedBody.success) {
    return { ok: false, error: { fieldErrors } };
  }
  return {
    ok: true,
    value: { round: parsedRound.data, title: parsedTitle.data, body: parsedBody.data },
  };
}
