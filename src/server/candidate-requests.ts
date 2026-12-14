import { Role } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import type { CandidateRequestRow } from "@/lib/referrals/candidate-view";
import { canReach } from "@/lib/referrals/sandbox";

/**
 * Candidate-side reads (#28). Every query selects an explicit field list, and none of them
 * touches `privateNotes`: a private note must never reach candidate code (CLAUDE.md).
 */

/** The signed-in candidate's requests, newest first (AC3). */
export function listMyRequests(candidateId: string) {
  return db.referralRequest.findMany({
    where: { candidateId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      company: true,
      roleTitle: true,
      status: true,
      updatedAt: true,
      referrer: { select: { name: true } },
    },
  });
}

export type MyRequestSummary = Awaited<ReturnType<typeof listMyRequests>>[number];

/** One request as the candidate page needs it (AC4). Check `canViewRequest` before showing it. */
export function findRequestForCandidatePage(id: string): Promise<CandidateRequestRow | null> {
  return db.referralRequest.findUnique({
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
      referrer: { select: { name: true } },
      statusChanges: {
        select: { id: true, from: true, to: true, actorId: true, reason: true, createdAt: true },
      },
      feedback: { select: { id: true, round: true, title: true, body: true, createdAt: true } },
    },
  });
}

export type OpenReferrer = {
  id: string;
  name: string;
  headline: string | null;
  companies: string[];
};

/**
 * Referrers a candidate can send a request to: accepting, with at least one company (#28 AC1),
 * and in the candidate's own group, test or real (#48 AC2). Emails are read here to apply that
 * rule and never leave the server.
 */
export async function listOpenReferrers(candidate: SessionUser): Promise<OpenReferrer[]> {
  const [{ email }, profiles] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: candidate.id }, select: { email: true } }),
    db.referrerProfile.findMany({
      where: {
        acceptingRequests: true,
        companies: { isEmpty: false },
        user: { role: Role.REFERRER },
      },
      select: {
        userId: true,
        headline: true,
        companies: true,
        user: { select: { name: true, email: true } },
      },
      orderBy: { user: { name: "asc" } },
    }),
  ]);
  return profiles
    .filter((profile) => canReach(email, profile.user.email))
    .map((profile) => ({
      id: profile.userId,
      name: profile.user.name ?? "Unnamed referrer",
      headline: profile.headline,
      companies: [...profile.companies].sort((a, b) => a.localeCompare(b)),
    }));
}
