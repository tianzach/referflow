import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DateText } from "@/components/date-text";
import { SiteHeader } from "@/components/site-header";
import { STATUS_LABELS, StatusBadge } from "@/components/status-badge";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import { canReadFeedback, canViewRequest } from "@/lib/auth/policy";
import { toCandidateView, type TimelineEntry } from "@/lib/referrals/candidate-view";
import { findRequestForCandidatePage } from "@/server/candidate-requests";
import { requireUser } from "@/server/session";
import { WithdrawRequest } from "./withdraw-request";

export const metadata: Metadata = { title: "Referral request" };

export default function RequestPage({ params }: PageProps<"/candidate/requests/[id]">) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <Link
          href="/candidate"
          className="text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300"
        >
          ← My requests
        </Link>
        <Suspense fallback={<p className="mt-6 text-zinc-600">Loading the request…</p>}>
          <RequestDetail params={params} />
        </Suspense>
      </main>
    </>
  );
}

function timelineLabel(entry: TimelineEntry, referrerName: string): string {
  if (entry.from === null) return entry.byYou ? "You submitted the request" : "Submitted";
  const step = `${STATUS_LABELS[entry.from]} → ${STATUS_LABELS[entry.to]}`;
  if (entry.to === RequestStatus.CLOSED && entry.byYou) return `You withdrew the request (${step})`;
  // #35 AC6: only the owner and the assigned referrer can move a request, so a step that isn't
  // the candidate's own is the referrer's.
  return entry.byYou ? step : `${step}, by ${referrerName}`;
}

async function RequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(Role.CANDIDATE);
  const row = await findRequestForCandidatePage(id);
  // Another user's request and an unknown id look the same (AC4), so ids can't be probed.
  if (!row || !canViewRequest(user, row).ok) notFound();
  const view = toCandidateView(row, user);
  const showFeedback = canReadFeedback(user, row).ok && view.feedback.length > 0;

  return (
    <article className="mt-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">{view.roleTitle}</h1>
          <p className="mt-1 text-zinc-600 dark:text-zinc-300">
            {view.company} · Referrer: {view.referrerName ?? "Unnamed referrer"}
          </p>
        </div>
        <StatusBadge status={view.status} />
      </header>

      {view.declineReason && (
        <p className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          <span className="font-medium">Declined:</span> {view.declineReason}
        </p>
      )}

      <section aria-labelledby="timeline-heading" className="mt-8">
        <h2 id="timeline-heading" className="text-lg font-semibold">
          Timeline
        </h2>
        <ol className="mt-3 space-y-3 border-l border-zinc-200 pl-4 dark:border-zinc-800">
          {view.timeline.map((entry) => (
            <li key={entry.id}>
              <p className="font-medium">
                {timelineLabel(entry, view.referrerName ?? "your referrer")}
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                <DateText date={entry.at} withTime />
              </p>
              {entry.reason && <p className="mt-1 text-sm">{entry.reason}</p>}
            </li>
          ))}
        </ol>
      </section>

      {showFeedback && (
        <section aria-labelledby="feedback-heading" className="mt-8">
          <h2 id="feedback-heading" className="text-lg font-semibold">
            Interview feedback
          </h2>
          <ul className="mt-3 space-y-4">
            {view.feedback.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
              >
                <p className="font-medium">
                  Round {item.round}: {item.title}
                </p>
                <p className="mt-2 text-sm whitespace-pre-wrap">{item.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="details-heading" className="mt-8">
        <h2 id="details-heading" className="text-lg font-semibold">
          What you sent
        </h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="font-medium text-zinc-600 dark:text-zinc-400">Submitted</dt>
          <dd>
            <DateText date={view.createdAt} withTime />
          </dd>
          <dt className="font-medium text-zinc-600 dark:text-zinc-400">Job posting</dt>
          <dd className="break-all">
            <a
              href={view.jobUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="text-indigo-700 underline dark:text-indigo-300"
            >
              {view.jobUrl}
            </a>
          </dd>
          <dt className="font-medium text-zinc-600 dark:text-zinc-400">Resume</dt>
          <dd className="break-all">
            <a
              href={view.resumeUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="text-indigo-700 underline dark:text-indigo-300"
            >
              {view.resumeUrl}
            </a>
          </dd>
          {view.candidateNote && (
            <>
              <dt className="font-medium text-zinc-600 dark:text-zinc-400">Your note</dt>
              <dd className="whitespace-pre-wrap">{view.candidateNote}</dd>
            </>
          )}
          <dt className="font-medium text-zinc-600 dark:text-zinc-400">Job description</dt>
          <dd className="max-h-96 overflow-auto rounded-lg bg-zinc-50 p-3 whitespace-pre-wrap dark:bg-zinc-900">
            {view.jobDescription}
          </dd>
        </dl>
      </section>

      {view.canWithdraw && <WithdrawRequest requestId={view.id} />}
    </article>
  );
}
