import { canWriteFeedback, canWritePrivateNote, type SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import type { FeedbackInput, NoteInput } from "@/lib/referrals/notes-input";

export type NoteOutcome = { ok: true } | { ok: false; error: "NOT_FOUND" };
export type FeedbackOutcome = { ok: true } | { ok: false; error: "NOT_FOUND" | "NOT_REFERRED_YET" };

/** Who a request belongs to, where it stands and how it got there: all the policy needs. */
function requestParties(id: string) {
  return db.referralRequest.findUnique({
    where: { id },
    select: {
      candidateId: true,
      referrerId: true,
      status: true,
      // #17: a CLOSED request takes feedback only if one of these moved it to REFERRED.
      statusChanges: { select: { to: true } },
    },
  });
}

/**
 * #36 AC2: only the referrer a request is addressed to adds a private note, in any status. Anyone
 * else, and an unknown id, gets NOT_FOUND. Notes live in their own table and are never selected
 * by candidate code (CLAUDE.md, decision 4).
 */
export async function addPrivateNote(
  user: SessionUser,
  requestId: string,
  note: NoteInput,
): Promise<NoteOutcome> {
  const request = await requestParties(requestId);
  if (!request || !canWritePrivateNote(user, request).ok) return { ok: false, error: "NOT_FOUND" };
  await db.privateNote.create({
    data: { requestId, authorId: user.id, body: note.body },
    select: { id: true },
  });
  return { ok: true };
}

/**
 * #36 AC4: only the assigned referrer writes interview feedback, and only once the request has
 * been referred (for a CLOSED request, before it closed: #17). The policy checks the party first,
 * so anyone else gets NOT_FOUND and never learns the request's stage.
 */
export async function addInterviewFeedback(
  user: SessionUser,
  requestId: string,
  feedback: FeedbackInput,
): Promise<FeedbackOutcome> {
  const request = await requestParties(requestId);
  if (!request) return { ok: false, error: "NOT_FOUND" };
  const allowed = canWriteFeedback(user, request);
  if (!allowed.ok) {
    return { ok: false, error: allowed.error === "FORBIDDEN" ? "NOT_FOUND" : "NOT_REFERRED_YET" };
  }
  await db.interviewFeedback.create({
    data: { requestId, authorId: user.id, ...feedback },
    select: { id: true },
  });
  return { ok: true };
}
