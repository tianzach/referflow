import Link from "next/link";
import { Suspense } from "react";
import { signOutAction } from "@/app/(auth)/actions";
import { Role } from "@/generated/prisma/enums";
import { homeFor } from "@/lib/auth/routes";
import { getCurrentUser } from "@/server/session";
import { LogoMark } from "./logo-mark";

/** App header for signed-in areas and auth pages. The user menu reads the session, so it streams. */
export function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 bg-background dark:border-zinc-800">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <LogoMark />
          ReferFlow
        </Link>
        <Suspense fallback={<span className="h-9" aria-hidden="true" />}>
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}

async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <nav aria-label="Account" className="flex items-center gap-3 text-sm font-medium">
        <Link className="text-zinc-600 hover:text-foreground dark:text-zinc-300" href="/sign-in">
          Sign in
        </Link>
        <Link
          className="rounded-full bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-500"
          href="/sign-up"
        >
          Get started
        </Link>
      </nav>
    );
  }
  return (
    <nav aria-label="Account" className="flex items-center gap-3 text-sm">
      <Link href={homeFor(user.role)} className="font-medium hover:text-indigo-600">
        {user.role === Role.REFERRER ? "Review queue" : "My requests"}
      </Link>
      <span className="hidden text-zinc-600 sm:inline dark:text-zinc-400">
        Signed in as <span className="font-medium text-foreground">{user.name ?? "you"}</span>
      </span>
      <form action={signOutAction}>
        <button
          type="submit"
          className="rounded-full border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Sign out
        </button>
      </form>
    </nav>
  );
}
