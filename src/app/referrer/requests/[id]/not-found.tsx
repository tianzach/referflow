import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

/**
 * Same page for a request addressed to someone else and for an id that doesn't exist (#34 AC4).
 * notFound() replaces the whole page, so this renders the header and main landmark itself.
 */
export default function ReferrerRequestNotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <div className="rounded-xl border border-dashed border-zinc-300 p-8 dark:border-zinc-700">
          <h1 className="text-2xl font-semibold tracking-tight">Request not found</h1>
          <p className="mt-2 text-zinc-600 dark:text-zinc-300">
            This request doesn&apos;t exist, or it isn&apos;t addressed to you.
          </p>
          <Link
            href="/referrer"
            className="mt-4 inline-block font-medium text-indigo-700 hover:underline dark:text-indigo-300"
          >
            Back to the review queue
          </Link>
        </div>
      </main>
    </>
  );
}
