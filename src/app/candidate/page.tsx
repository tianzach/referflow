import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { Role } from "@/generated/prisma/enums";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "My referral requests" };

export default function CandidateHome() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">My referral requests</h1>
        <Suspense fallback={<p className="mt-6 text-zinc-600">Loading…</p>}>
          <Greeting />
        </Suspense>
      </main>
    </>
  );
}

async function Greeting() {
  const user = await requireUser(Role.CANDIDATE);
  return (
    <div className="mt-6 rounded-xl border border-dashed border-zinc-300 p-8 dark:border-zinc-700">
      <p className="font-medium">Welcome, {user.name ?? "there"}.</p>
      <p className="mt-2 text-zinc-600 dark:text-zinc-300">
        Requests you send to referrers will appear here with their status and feedback.
      </p>
    </div>
  );
}
