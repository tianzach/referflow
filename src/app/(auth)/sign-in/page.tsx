import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SECONDARY_BUTTON } from "@/components/form-field";
import { Role } from "@/generated/prisma/enums";
import { demoSignInAction } from "../actions";
import { DemoUnavailableNotice, SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-300">
        New to ReferFlow?{" "}
        <Link
          href="/sign-up"
          className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
        >
          Create an account
        </Link>
      </p>
      <div className="mt-8">
        <Suspense>
          <SignInForm />
        </Suspense>
      </div>

      <section
        aria-labelledby="demo-title"
        className="mt-10 border-t border-zinc-200 pt-8 dark:border-zinc-800"
      >
        <h2 id="demo-title" className="text-sm font-semibold">
          Just looking around?
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Try ReferFlow with a demo account. Its data is shared and may be reset.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <form action={demoSignInAction}>
            <input type="hidden" name="role" value={Role.CANDIDATE} />
            <button type="submit" className={SECONDARY_BUTTON}>
              Try as a candidate
            </button>
          </form>
          <form action={demoSignInAction}>
            <input type="hidden" name="role" value={Role.REFERRER} />
            <button type="submit" className={SECONDARY_BUTTON}>
              Try as a referrer
            </button>
          </form>
        </div>
        <Suspense>
          <DemoUnavailableNotice />
        </Suspense>
      </section>
    </>
  );
}
