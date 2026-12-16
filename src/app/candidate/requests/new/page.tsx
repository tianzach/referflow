import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { Role } from "@/generated/prisma/enums";
import { assistantAuthor, assistantMode } from "@/lib/assistant/mode";
import { listOpenReferrers } from "@/server/candidate-requests";
import { requireUser } from "@/server/session";
import { NewRequestForm } from "./new-request-form";

export const metadata: Metadata = { title: "New referral request" };

export default function NewRequestPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
        <Link
          href="/candidate"
          className="text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300"
        >
          ← My requests
        </Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">New referral request</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-300">
          A complete request (the exact role, the job description and a resume the referrer can
          open) is much easier to say yes to.
        </p>
        <Suspense fallback={<p className="mt-8 text-zinc-600">Loading referrers…</p>}>
          <NewRequest />
        </Suspense>
      </main>
    </>
  );
}

async function NewRequest() {
  const candidate = await requireUser(Role.CANDIDATE);
  const referrers = await listOpenReferrers(candidate);
  if (referrers.length === 0) {
    return (
      <p className="mt-8 rounded-xl border border-dashed border-zinc-300 p-6 dark:border-zinc-700">
        No referrers are accepting requests right now. Check back soon.
      </p>
    );
  }
  // Read per request on the server: the client only learns which model writes the analysis, or
  // that the assistant is off (#68 AC4).
  const assistantBy = assistantAuthor(assistantMode(process.env));
  return <NewRequestForm referrers={referrers} assistantBy={assistantBy} />;
}
