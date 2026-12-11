import { RequestStatus } from "@/generated/prisma/enums";
import type {
  InterviewFeedbackModel,
  ReferralRequestModel,
  StatusChangeModel,
} from "@/generated/prisma/models";
import { partyOf, type Actor } from "./parties";
import { allowedTransitions } from "./status-machine";

/** The request as the candidate page loads it: an explicit `select`, with no private notes. */
export type CandidateRequestRow = Pick<
  ReferralRequestModel,
  | "id"
  | "candidateId"
  | "referrerId"
  | "company"
  | "roleTitle"
  | "jobDescription"
  | "jobUrl"
  | "resumeUrl"
  | "candidateNote"
  | "status"
  | "declineReason"
  | "createdAt"
  | "updatedAt"
> & {
  referrer: { name: string | null };
  statusChanges: readonly Pick<
    StatusChangeModel,
    "id" | "from" | "to" | "actorId" | "reason" | "createdAt"
  >[];
  feedback: readonly Pick<
    InterviewFeedbackModel,
    "id" | "round" | "title" | "body" | "createdAt"
  >[];
};

export type TimelineEntry = {
  id: string;
  from: RequestStatus | null;
  to: RequestStatus;
  reason: string | null;
  at: Date;
  /** The viewer made this change (e.g. submitted or withdrew). */
  byYou: boolean;
};

export type FeedbackEntry = { id: string; round: number; title: string; body: string; at: Date };

export type CandidateRequestView = {
  id: string;
  company: string;
  roleTitle: string;
  jobDescription: string;
  jobUrl: string;
  resumeUrl: string;
  candidateNote: string | null;
  status: RequestStatus;
  declineReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  referrerName: string | null;
  timeline: TimelineEntry[];
  feedback: FeedbackEntry[];
  canWithdraw: boolean;
};

/**
 * Build what a candidate may see of a request (AC4). Every field is copied by name, so anything
 * else on `row` (such as private notes, if a query ever included them) is dropped. Access is the
 * caller's job: check `canViewRequest` first.
 */
export function toCandidateView(row: CandidateRequestRow, viewer: Actor): CandidateRequestView {
  const timeline = row.statusChanges
    .map((change) => ({
      id: change.id,
      from: change.from,
      to: change.to,
      reason: change.reason,
      at: change.createdAt,
      byYou: change.actorId === viewer.id,
    }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  const feedback = row.feedback
    .map((item) => ({
      id: item.id,
      round: item.round,
      title: item.title,
      body: item.body,
      at: item.createdAt,
    }))
    .sort((a, b) => a.round - b.round || a.at.getTime() - b.at.getTime());

  return {
    id: row.id,
    company: row.company,
    roleTitle: row.roleTitle,
    jobDescription: row.jobDescription,
    jobUrl: row.jobUrl,
    resumeUrl: row.resumeUrl,
    candidateNote: row.candidateNote,
    status: row.status,
    declineReason: row.status === RequestStatus.DECLINED ? row.declineReason : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    referrerName: row.referrer.name,
    timeline,
    feedback,
    // Withdrawing is the owner's move to CLOSED; an assigned referrer closing is a different action.
    canWithdraw:
      partyOf(row, viewer) === "owner" &&
      allowedTransitions(row, viewer).includes(RequestStatus.CLOSED),
  };
}
