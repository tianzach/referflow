import { canReadPrivateNote, canReviewRequest, type SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import type { QueueRequestRow } from "@/lib/referrals/referrer-queue";

/**
 * Referrer-side reads (#34). Every query is scoped to the signed-in referrer and selects an
 * explicit field list, so a request addressed to someone else never reaches this code's callers.
 */

/** The signed-in referrer's requests, for the queue (AC1, AC2). */
export function listQueueRequests(referrer: SessionUser): Promise<QueueRequestRow[]> {
  return db.referralRequest.findMany({
    where: { referrerId: referrer.id },
    select: {
      id: true,
      company: true,
      roleTitle: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      candidate: { select: { name: true } },
    },
  });
}

/**
 * One request for the referrer's request page (AC4), or null. The owning candidate, any other
 * user and an unknown id all get null, so the page answers them with the same not-found.
 */
export async function getRequestForReferrer(user: SessionUser, id: string) {
  const row = await db.referralRequest.findUnique({
    where: { id },
    select: {
      id: true,
      candidateId: true,
      referrerId: true,
      company: true,
      roleTitle: true,
      jobDescription: true,
      jobUrl: true,
      resumeUrl: true,
      candidateNote: true,
      status: true,
      declineReason: true,
      createdAt: true,
      updatedAt: true,
      candidate: { select: { name: true, email: true } },
      statusChanges: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, from: true, to: true, actorId: true, reason: true, createdAt: true },
      },
      // #36: the referrer's own private notes (newest first) and the feedback they've written.
      privateNotes: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, authorId: true, body: true, createdAt: true },
      },
      feedback: {
        orderBy: [{ round: "asc" }, { createdAt: "asc" }],
        select: { id: true, round: true, title: true, body: true, createdAt: true },
      },
    },
  });
  if (!row || !canReviewRequest(user, row).ok) return null;
  // A private note is for its author only (canReadPrivateNote), even on the referrer's own page.
  return {
    ...row,
    privateNotes: row.privateNotes.filter((note) => canReadPrivateNote(user, note).ok),
  };
}

export type ReferrerRequestRow = NonNullable<Awaited<ReturnType<typeof getRequestForReferrer>>>;
