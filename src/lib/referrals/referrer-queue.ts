import { RequestStatus } from "@/generated/prisma/enums";
import type { ReferralRequestModel } from "@/generated/prisma/models";

export type QueueTab = "pending" | "active" | "closed";

/** The tabs in the order the page shows them. */
export const QUEUE_TABS: readonly QueueTab[] = ["pending", "active", "closed"];

/** A request as the referrer's queue loads it: an explicit `select`, scoped to the referrer. */
export type QueueRequestRow = Pick<
  ReferralRequestModel,
  "id" | "company" | "roleTitle" | "status" | "createdAt" | "updatedAt"
> & { candidate: { name: string | null } };

export type QueueRow = {
  id: string;
  company: string;
  roleTitle: string;
  candidateName: string;
  status: RequestStatus;
  submittedAt: Date;
  lastChangeAt: Date;
};

export type ReferrerQueue = { tab: QueueTab; counts: Record<QueueTab, number>; rows: QueueRow[] };

const TAB_OF: Record<RequestStatus, QueueTab> = {
  [RequestStatus.PENDING]: "pending",
  [RequestStatus.APPROVED]: "active",
  [RequestStatus.REFERRED]: "active",
  [RequestStatus.INTERVIEWING]: "active",
  [RequestStatus.DECLINED]: "closed",
  [RequestStatus.OFFER]: "closed",
  [RequestStatus.CLOSED]: "closed",
};

/** #34 AC1: the tab a request sits in. Pending waits for a decision; the end states are closed. */
export function tabOf(status: RequestStatus): QueueTab {
  return TAB_OF[status];
}

/** #34 AC1: `?tab=` picks the tab; anything else, including a repeated parameter, is pending. */
export function parseQueueTab(raw: string | string[] | undefined): QueueTab {
  return QUEUE_TABS.find((tab) => tab === raw) ?? "pending";
}

/**
 * #34 AC1: the open tab's rows and every tab's count. Pending requests come oldest first, because
 * they have waited longest; the others most recently changed first.
 */
export function toReferrerQueue(
  requests: readonly QueueRequestRow[],
  tab: QueueTab,
): ReferrerQueue {
  const counts: Record<QueueTab, number> = { pending: 0, active: 0, closed: 0 };
  for (const request of requests) counts[tabOf(request.status)] += 1;

  const rows = requests
    .filter((request) => tabOf(request.status) === tab)
    .map((request) => ({
      id: request.id,
      company: request.company,
      roleTitle: request.roleTitle,
      candidateName: request.candidate.name ?? "Unnamed candidate",
      status: request.status,
      submittedAt: request.createdAt,
      lastChangeAt: request.updatedAt,
    }))
    .sort((a, b) =>
      tab === "pending"
        ? a.submittedAt.getTime() - b.submittedAt.getTime()
        : b.lastChangeAt.getTime() - a.lastChangeAt.getTime(),
    );

  return { tab, counts, rows };
}
