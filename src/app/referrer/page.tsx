import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DateText } from "@/components/date-text";
import { SiteHeader } from "@/components/site-header";
import { StatusBadge } from "@/components/status-badge";
import { Role } from "@/generated/prisma/enums";
import { summarizeQuota } from "@/lib/referrals/quota-summary";
import {
  parseQueueTab,
  QUEUE_TABS,
  toReferrerQueue,
  type QueueTab,
} from "@/lib/referrals/referrer-queue";
import { getOwnProfile, type OwnProfile } from "@/server/referrer-profile";
import { listQueueRequests } from "@/server/referrer-requests";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Review queue" };

const TAB_LABELS: Record<QueueTab, string> = {
  pending: "Pending",
  active: "In progress",
  closed: "Closed",
};

const EMPTY_TAB: Record<QueueTab, string> = {
  pending: "No requests are waiting for you.",
  active: "Nothing in progress. Approved, referred and interviewing requests show up here.",
  closed: "Nothing closed yet. Declined, withdrawn and finished requests show up here.",
};

const LINK = "font-medium text-indigo-700 hover:underline dark:text-indigo-300";

export default function ReferrerHome({ searchParams }: PageProps<"/referrer">) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Review queue</h1>
        <Suspense fallback={<p className="mt-6 text-zinc-600">Loading your queue…</p>}>
          <Queue searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

async function Queue({ searchParams }: { searchParams: PageProps<"/referrer">["searchParams"] }) {
  const user = await requireUser(Role.REFERRER);
  const [{ tab }, profile, requests] = await Promise.all([
    searchParams,
    getOwnProfile(user, new Date()),
    listQueueRequests(user),
  ]);
  const queue = toReferrerQueue(requests, parseQueueTab(tab));

  return (
    <>
      <ProfileLine profile={profile} />
      <nav
        aria-label="Queue tabs"
        className="mt-8 flex gap-1 border-b border-zinc-200 dark:border-zinc-800"
      >
        {QUEUE_TABS.map((name) => {
          const current = name === queue.tab;
          return (
            <Link
              key={name}
              href={`/referrer?tab=${name}`}
              aria-current={current ? "page" : undefined}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium ${
                current
                  ? "border-indigo-600 text-indigo-700 dark:text-indigo-300"
                  : "border-transparent text-zinc-600 hover:text-foreground dark:text-zinc-400"
              }`}
            >
              {TAB_LABELS[name]}
              <span className="rounded-full bg-zinc-100 px-2 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                {queue.counts[name]}
              </span>
            </Link>
          );
        })}
      </nav>
      {queue.rows.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-zinc-300 p-8 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
          {EMPTY_TAB[queue.tab]}
        </p>
      ) : (
        <ul
          aria-label={`${TAB_LABELS[queue.tab]} requests`}
          className="mt-6 divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800"
        >
          {queue.rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/referrer/requests/${row.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 hover:bg-zinc-50 focus-visible:bg-zinc-50 focus-visible:outline-none dark:hover:bg-zinc-900 dark:focus-visible:bg-zinc-900"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {row.roleTitle} · {row.company}
                  </span>
                  <span className="block text-sm text-zinc-600 dark:text-zinc-400">
                    From {row.candidateName} ·{" "}
                    {queue.tab === "pending" ? (
                      <>
                        sent <DateText date={row.submittedAt} />
                      </>
                    ) : (
                      <>
                        updated <DateText date={row.lastChangeAt} />
                      </>
                    )}
                  </span>
                </span>
                <StatusBadge status={row.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** This month's quota and the way to the profile (#33), or the hint a new referrer needs. */
function ProfileLine({ profile }: { profile: OwnProfile | null }) {
  if (!profile || profile.companies.length === 0) {
    return (
      <p className="mt-4">
        Candidates can&rsquo;t find you until you add a company.{" "}
        <Link href="/referrer/profile" className={LINK}>
          Set your companies and quota
        </Link>
      </p>
    );
  }
  return (
    <p className="mt-4 text-zinc-700 dark:text-zinc-300">
      {summarizeQuota(profile.usage, profile.monthlyQuota)}{" "}
      {!profile.acceptingRequests && "You aren’t accepting new requests right now. "}
      <Link href="/referrer/profile" className={LINK}>
        Edit your companies and quota
      </Link>
    </p>
  );
}
