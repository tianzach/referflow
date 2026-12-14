import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DateText } from "@/components/date-text";
import { SiteHeader } from "@/components/site-header";
import { STATUS_LABELS, StatusBadge } from "@/components/status-badge";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import { canWriteFeedback } from "@/lib/auth/policy";
import { allowedTransitions } from "@/lib/referrals/status-machine";
import { getRequestForReferrer, type ReferrerRequestRow } from "@/server/referrer-requests";
import { requireUser } from "@/server/session";
import { MoveRequest } from "./move-request";
import { FeedbackForm, NoteForm } from "./notes-forms";

export const metadata: Metadata = { title: "Referral request" };

const TERM = "font-medium text-zinc-600 dark:text-zinc-400";
const EXTERNAL_LINK = "text-indigo-700 underline dark:text-indigo-300";

export default function ReferrerRequestPage({ params }: PageProps<"/referrer/requests/[id]">) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <Link
          href="/referrer"
          className="text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300"
        >
          ← Review queue
        </Link>
        <Suspense fallback={<p className="mt-6 text-zinc-600">Loading the request…</p>}>
          <RequestDetail params={params} />
        </Suspense>
      </main>
    </>
  );
}

type Change = ReferrerRequestRow["statusChanges"][number];

function timelineLabel(change: Change, referrerId: string): string {
  if (change.from === null) return "Submitted by the candidate";
  const step = `${STATUS_LABELS[change.from]} → ${STATUS_LABELS[change.to]}`;
  if (change.actorId === referrerId) return `${step}, by you`;
  // Only the owner or the assigned referrer can move a request, so this is the candidate.
  if (change.to === RequestStatus.CLOSED) return `Withdrawn by the candidate (${step})`;
  return step;
}

async function RequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(Role.REFERRER);
  const request = await getRequestForReferrer(user, id);
  // Someone else's request and an unknown id look the same (AC4), so ids can't be probed.
  if (!request) notFound();
  // AC1: only the moves the status machine gives this referrer get a button.
  const moves = allowedTransitions(request, user);
  // #36 AC4: feedback only once the request has been referred; the next round is suggested.
  const canAddFeedback = canWriteFeedback(user, request).ok;
  const nextRound = Math.min(20, (request.feedback.at(-1)?.round ?? 0) + 1);

  return (
    <article className="mt-4">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">{request.roleTitle}</h1>
          <p className="mt-1 text-zinc-600 dark:text-zinc-300">{request.company}</p>
        </div>
        <StatusBadge status={request.status} />
      </header>

      {request.status === RequestStatus.DECLINED && request.declineReason && (
        <p className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          <span className="font-medium">You declined:</span> {request.declineReason}
        </p>
      )}

      <section
        aria-labelledby="move-heading"
        className="mt-8 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
      >
        <h2 id="move-heading" className="text-lg font-semibold">
          Move the request
        </h2>
        {moves.length > 0 ? (
          <MoveRequest key={request.status} requestId={request.id} moves={moves} />
        ) : (
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            This request is finished, so there is nothing more to move.
          </p>
        )}
      </section>

      <section aria-labelledby="feedback-heading" className="mt-8">
        <h2 id="feedback-heading" className="text-lg font-semibold">
          Interview feedback
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
          The candidate sees this on their request page.
        </p>
        {canAddFeedback ? (
          <FeedbackForm requestId={request.id} nextRound={nextRound} />
        ) : (
          <p className="mt-3 text-sm">
            You can add feedback once you&apos;ve referred the candidate.
          </p>
        )}
        {request.feedback.length > 0 && (
          <ul aria-label="Feedback so far" className="mt-4 space-y-3">
            {request.feedback.map((item) => (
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
        )}
      </section>

      <section aria-labelledby="notes-heading" className="mt-8">
        <h2 id="notes-heading" className="text-lg font-semibold">
          Private notes
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
          Only you can see these. The candidate never does.
        </p>
        <NoteForm requestId={request.id} />
        {request.privateNotes.length > 0 && (
          <ul aria-label="Your notes" className="mt-4 space-y-3">
            {request.privateNotes.map((note) => (
              <li
                key={note.id}
                className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  <DateText date={note.createdAt} withTime />
                </p>
                <p className="mt-1 text-sm whitespace-pre-wrap">{note.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="sent-heading" className="mt-8">
        <h2 id="sent-heading" className="text-lg font-semibold">
          What the candidate sent
        </h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className={TERM}>Candidate</dt>
          <dd>
            {request.candidate.name ?? "Unnamed candidate"} ·{" "}
            <a href={`mailto:${request.candidate.email}`} className={EXTERNAL_LINK}>
              {request.candidate.email}
            </a>
          </dd>
          <dt className={TERM}>Sent</dt>
          <dd>
            <DateText date={request.createdAt} withTime />
          </dd>
          <dt className={TERM}>Job posting</dt>
          <dd className="break-all">
            <a
              href={request.jobUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={EXTERNAL_LINK}
            >
              {request.jobUrl}
            </a>
          </dd>
          <dt className={TERM}>Resume</dt>
          <dd className="break-all">
            <a
              href={request.resumeUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={EXTERNAL_LINK}
            >
              {request.resumeUrl}
            </a>
          </dd>
          {request.candidateNote && (
            <>
              <dt className={TERM}>Their note</dt>
              <dd className="whitespace-pre-wrap">{request.candidateNote}</dd>
            </>
          )}
          <dt className={TERM}>Job description</dt>
          <dd className="max-h-96 overflow-auto rounded-lg bg-zinc-50 p-3 whitespace-pre-wrap dark:bg-zinc-900">
            {request.jobDescription}
          </dd>
        </dl>
      </section>

      <section className="mt-8">
        <h2 id="timeline-heading" className="text-lg font-semibold">
          Timeline
        </h2>
        <ol
          aria-labelledby="timeline-heading"
          className="mt-3 space-y-3 border-l border-zinc-200 pl-4 dark:border-zinc-800"
        >
          {request.statusChanges.map((change) => (
            <li key={change.id}>
              <p className="font-medium">{timelineLabel(change, request.referrerId)}</p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                <DateText date={change.createdAt} withTime />
              </p>
              {change.reason && <p className="mt-1 text-sm">{change.reason}</p>}
            </li>
          ))}
        </ol>
      </section>
    </article>
  );
}
