import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { Role } from "@/generated/prisma/enums";
import { getOwnProfile } from "@/server/referrer-profile";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Review queue" };

export default function ReferrerHome() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Review queue</h1>
        <Suspense fallback={<p className="mt-6 text-zinc-600">Loading…</p>}>
          <Greeting />
        </Suspense>
      </main>
    </>
  );
}

const LINK = "font-medium text-indigo-700 hover:underline dark:text-indigo-300";

async function Greeting() {
  const user = await requireUser(Role.REFERRER);
  const profile = await getOwnProfile(user, new Date());
  const findable = (profile?.companies.length ?? 0) > 0;
  return (
    <div className="mt-6 rounded-xl border border-dashed border-zinc-300 p-8 dark:border-zinc-700">
      <p className="font-medium">Welcome, {user.name ?? "there"}.</p>
      <p className="mt-2 text-zinc-600 dark:text-zinc-300">
        Requests addressed to you will appear here, along with your monthly quota.
      </p>
      {findable ? (
        <p className="mt-4">
          <Link href="/referrer/profile" className={LINK}>
            Edit your companies and quota
          </Link>
          {!profile?.acceptingRequests && " · You aren’t accepting new requests right now."}
        </p>
      ) : (
        <p className="mt-4">
          Candidates can&rsquo;t find you until you add a company.{" "}
          <Link href="/referrer/profile" className={LINK}>
            Set your companies and quota
          </Link>
        </p>
      )}
    </div>
  );
}
