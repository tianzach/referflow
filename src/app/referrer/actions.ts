"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Role } from "@/generated/prisma/enums";
import {
  parseReferrerProfile,
  type ProfileFieldErrors,
  type ReferrerProfileForm,
} from "@/lib/referrals/profile-input";
import { parseFeedback, parseNote, type FeedbackFieldErrors } from "@/lib/referrals/notes-input";
import { parseMoveInput } from "@/lib/referrals/referrer-move";
import { moveRequest, type MoveOutcome } from "@/server/move-request";
import { saveOwnProfile } from "@/server/referrer-profile";
import { addInterviewFeedback, addPrivateNote } from "@/server/request-notes";
import { requireUser } from "@/server/session";

/**
 * `savedAt` keys the form: it changes only when a save succeeds, so the fields remount with the
 * stored values then, and a refused save keeps what the referrer typed.
 */
export type ProfileFormState =
  | { status: "invalid"; fieldErrors: ProfileFieldErrors; savedAt?: number }
  | { status: "saved"; savedAt: number; values: ReferrerProfileForm }
  | undefined;

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value : "");

/**
 * Save the signed-in referrer's profile (#33 AC2, AC3): authenticate → validate (AC1) → policy
 * and upsert (`saveOwnProfile`) → refresh the page. The owner is the session user; the form
 * carries no id.
 */
export async function saveProfileAction(
  previous: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const user = await requireUser(Role.REFERRER);
  const parsed = parseReferrerProfile({
    headline: text(form.get("headline")),
    companies: text(form.get("companies")),
    monthlyQuota: text(form.get("monthlyQuota")),
    acceptingRequests: form.get("acceptingRequests") === "on",
  });
  if (!parsed.ok) {
    return { status: "invalid", fieldErrors: parsed.error.fieldErrors, savedAt: previous?.savedAt };
  }

  const outcome = await saveOwnProfile(user, parsed.value);
  if (!outcome.ok) redirect("/");
  refresh();

  const { headline, companies, monthlyQuota, acceptingRequests } = parsed.value;
  return {
    status: "saved",
    savedAt: Date.now(),
    values: {
      headline: headline ?? "",
      companies: companies.join("\n"),
      monthlyQuota: String(monthlyQuota),
      acceptingRequests,
    },
  };
}

/** A refused move: a message for the reason field, or one for the whole form. */
export type MoveFormState = { reasonError?: string; formError?: string } | undefined;

const MOVE_ERRORS: Record<Extract<MoveOutcome, { ok: false }>["error"], string> = {
  NOT_FOUND: "This request can't be found.",
  NOT_ALLOWED: "That step isn't available for this request any more.",
  REASON_REQUIRED: "Tell the candidate why you're declining.",
  QUOTA_EXCEEDED:
    "You've used this month's quota. Close an approved request or wait until next month to approve another.",
  CHANGED: "This request changed while you were looking at it. Here is where it stands now.",
};

/**
 * Move a request one step (#35): authenticate → validate (Zod) → moveRequest, which checks the
 * policy, the status machine and the quota inside one transaction → refresh the page. A refused
 * move leaves everything as it was and says why.
 */
export async function moveRequestAction(
  _previous: MoveFormState,
  form: FormData,
): Promise<MoveFormState> {
  const user = await requireUser(Role.REFERRER);
  const parsed = parseMoveInput({
    requestId: text(form.get("requestId")),
    to: text(form.get("to")),
    reason: text(form.get("reason")),
  });
  if (!parsed.ok) {
    const { reason, requestId, to } = parsed.error.fieldErrors;
    return reason ? { reasonError: reason } : { formError: requestId ?? to };
  }

  const { requestId, to, reason } = parsed.value;
  const outcome = await moveRequest(user, requestId, to, reason);
  refresh();
  if (outcome.ok) return undefined;
  if (outcome.error === "REASON_REQUIRED") return { reasonError: MOVE_ERRORS.REASON_REQUIRED };
  return { formError: MOVE_ERRORS[outcome.error] };
}

/** The hidden request id on the notes and feedback forms. */
const requestIdInput = z.string().trim().min(1).max(64);
const REQUEST_NOT_FOUND = "This request can't be found.";

/** `savedAt` keys the form, so it clears after a save and keeps the text after a refusal. */
export type NoteFormState = { error?: string; savedAt?: number } | undefined;

/** #36 AC2: authenticate → validate → addPrivateNote (canWritePrivateNote) → refresh. */
export async function addNoteAction(
  previous: NoteFormState,
  form: FormData,
): Promise<NoteFormState> {
  const user = await requireUser(Role.REFERRER);
  const savedAt = previous?.savedAt;
  const parsed = parseNote({ body: text(form.get("note")) });
  if (!parsed.ok) return { error: parsed.error.fieldErrors.body, savedAt };
  const id = requestIdInput.safeParse(form.get("requestId"));
  if (!id.success) return { error: REQUEST_NOT_FOUND, savedAt };

  const outcome = await addPrivateNote(user, id.data, parsed.value);
  refresh();
  return outcome.ok ? { savedAt: Date.now() } : { error: REQUEST_NOT_FOUND, savedAt };
}

export type FeedbackFormState =
  { fieldErrors?: FeedbackFieldErrors; error?: string; savedAt?: number } | undefined;

/** #36 AC4: authenticate → validate → addInterviewFeedback (canWriteFeedback) → refresh. */
export async function addFeedbackAction(
  previous: FeedbackFormState,
  form: FormData,
): Promise<FeedbackFormState> {
  const user = await requireUser(Role.REFERRER);
  const savedAt = previous?.savedAt;
  const parsed = parseFeedback({
    round: text(form.get("round")),
    title: text(form.get("title")),
    body: text(form.get("feedback")),
  });
  if (!parsed.ok) return { fieldErrors: parsed.error.fieldErrors, savedAt };
  const id = requestIdInput.safeParse(form.get("requestId"));
  if (!id.success) return { error: REQUEST_NOT_FOUND, savedAt };

  const outcome = await addInterviewFeedback(user, id.data, parsed.value);
  refresh();
  if (outcome.ok) return { savedAt: Date.now() };
  return {
    error:
      outcome.error === "NOT_REFERRED_YET"
        ? "You can add feedback once you've referred the candidate."
        : REQUEST_NOT_FOUND,
    savedAt,
  };
}
