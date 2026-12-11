import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DateText } from "@/components/date-text";
import { SiteHeader } from "@/components/site-header";
import { StatusBadge } from "@/components/status-badge";
import { Role } from "@/generated/prisma/enums";
import { listMyRequests } from "@/server/candidate-requests";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "My referral requests" };

const NEW_REQUEST_LINK =
  "inline-flex h-10 items-center justify-center rounded-full bg-indigo-600 px-5 text-sm font-medium text-white transition-colors hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600";

export default function CandidateHome() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">My referral requests</h1>
          <Link href="/candidate/requests/new" className={NEW_REQUEST_LINK}>
            New request
          </Link>
        </div>
        <Suspense fallback={<p className="mt-6 text-zinc-600">Loading your requests…</p>}>
          <MyRequests />
        </Suspense>
      </main>
    </>
  );
}

async function MyRequests() {
  const user = await requireUser(Role.CANDIDATE);
  const requests = await listMyRequests(user.id);

  if (requests.length === 0) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-zinc-300 p-8 dark:border-zinc-700">
        <p className="font-medium">Welcome, {user.name ?? "there"}. You have no requests yet.</p>
        <p className="mt-2 text-zinc-600 dark:text-zinc-300">
          Pick a referrer, a company and a role, and add the job description and your resume link.
          You can follow every request here.
        </p>
        <Link href="/candidate/requests/new" className={`${NEW_REQUEST_LINK} mt-5`}>
          Create your first request
        </Link>
      </div>
    );
  }

  return (
    <ul
      aria-label="Your requests"
      className="mt-6 divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800"
    >
      {requests.map((request) => (
        <li key={request.id}>
          <Link
            href={`/candidate/requests/${request.id}`}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 hover:bg-zinc-50 focus-visible:bg-zinc-50 focus-visible:outline-none dark:hover:bg-zinc-900 dark:focus-visible:bg-zinc-900"
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {request.roleTitle} · {request.company}
              </span>
              <span className="block text-sm text-zinc-600 dark:text-zinc-400">
                Referrer: {request.referrer.name ?? "Unnamed referrer"} · Updated{" "}
                <DateText date={request.updatedAt} />
              </span>
            </span>
            <StatusBadge status={request.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
