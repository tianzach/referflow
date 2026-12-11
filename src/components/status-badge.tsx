import { RequestStatus } from "@/generated/prisma/enums";

export const STATUS_LABELS: Record<RequestStatus, string> = {
  [RequestStatus.PENDING]: "Pending",
  [RequestStatus.APPROVED]: "Approved",
  [RequestStatus.DECLINED]: "Declined",
  [RequestStatus.REFERRED]: "Referred",
  [RequestStatus.INTERVIEWING]: "Interviewing",
  [RequestStatus.OFFER]: "Offer",
  [RequestStatus.CLOSED]: "Closed",
};

const STATUS_STYLES: Record<RequestStatus, string> = {
  [RequestStatus.PENDING]:
    "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950 dark:text-amber-200",
  [RequestStatus.APPROVED]:
    "bg-sky-50 text-sky-800 ring-sky-600/20 dark:bg-sky-950 dark:text-sky-200",
  [RequestStatus.DECLINED]:
    "bg-red-50 text-red-800 ring-red-600/20 dark:bg-red-950 dark:text-red-200",
  [RequestStatus.REFERRED]:
    "bg-indigo-50 text-indigo-800 ring-indigo-600/20 dark:bg-indigo-950 dark:text-indigo-200",
  [RequestStatus.INTERVIEWING]:
    "bg-violet-50 text-violet-800 ring-violet-600/20 dark:bg-violet-950 dark:text-violet-200",
  [RequestStatus.OFFER]:
    "bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-950 dark:text-emerald-200",
  [RequestStatus.CLOSED]:
    "bg-zinc-100 text-zinc-700 ring-zinc-500/20 dark:bg-zinc-800 dark:text-zinc-200",
};

/** The status as a text label (never colour alone), styled per stage. */
export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
