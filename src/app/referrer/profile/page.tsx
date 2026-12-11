import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { Role } from "@/generated/prisma/enums";
import { summarizeQuota } from "@/lib/referrals/quota-summary";
import { getOwnProfile } from "@/server/referrer-profile";
import { requireUser } from "@/server/session";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Your referrer profile" };

export default function ReferrerProfilePage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
        <Link
          href="/referrer"
          className="text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300"
        >
          ← Review queue
        </Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Your referrer profile</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-300">
          Candidates choose a referrer by company, and see your headline when they do.
        </p>
        <Suspense fallback={<p className="mt-8 text-zinc-600">Loading your profile…</p>}>
          <Profile />
        </Suspense>
      </main>
    </>
  );
}

async function Profile() {
  const user = await requireUser(Role.REFERRER);
  const profile = await getOwnProfile(user, new Date());
  return (
    <>
      {profile?.isDemo && (
        <p className="mt-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          This is the shared demo account. Anyone trying the demo can see and change this profile,
          and it is reset whenever the demo data is seeded again.
        </p>
      )}
      {profile && (
        <p className="mt-6 text-sm text-zinc-700 dark:text-zinc-300">
          {summarizeQuota(profile.usage, profile.monthlyQuota)}
        </p>
      )}
      <ProfileForm
        initial={{
          headline: profile?.headline ?? "",
          companies: profile?.companies.join("\n") ?? "",
          monthlyQuota: profile ? String(profile.monthlyQuota) : "",
          acceptingRequests: profile?.acceptingRequests ?? true,
        }}
      />
    </>
  );
}
