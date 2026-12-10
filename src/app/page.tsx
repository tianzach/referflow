import Link from "next/link";
import { LogoMark } from "@/components/logo-mark";
import { RequestStatus } from "@/generated/prisma/enums";

type Step = { title: string; body: string };

const CANDIDATE_STEPS: Step[] = [
  {
    title: "Send a structured request",
    body: "Pick a referrer who covers your target company, then add the role, job description, job link and resume link. No more cold DMs missing half the details.",
  },
  {
    title: "Sharpen it with the AI assistant",
    body: "Compare your background with the job description to get a tailored referral blurb and an interview prep checklist before you send.",
  },
  {
    title: "Track every stage",
    body: "See your request move from pending to offer, and read the interview feedback your referrer shares with you.",
  },
];

const REFERRER_STEPS: Step[] = [
  {
    title: "Set your companies and quota",
    body: "Choose the companies you can refer to and a monthly limit. ReferFlow stops you approving past it and blocks duplicate requests.",
  },
  {
    title: "Work one review queue",
    body: "Every request arrives with the role, job description and resume attached. Approve it, or decline it with a reason.",
  },
  {
    title: "Update status and share feedback",
    body: "Move requests through the pipeline, keep private notes for yourself, and leave feedback the candidate can read.",
  },
];

const STATUS_LABEL: Record<RequestStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  DECLINED: "Declined",
  REFERRED: "Referred",
  INTERVIEWING: "Interviewing",
  OFFER: "Offer",
  CLOSED: "Closed",
};

const HAPPY_PATH: RequestStatus[] = [
  RequestStatus.PENDING,
  RequestStatus.APPROVED,
  RequestStatus.REFERRED,
  RequestStatus.INTERVIEWING,
  RequestStatus.OFFER,
];

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-background/90 backdrop-blur dark:border-zinc-800">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <LogoMark />
            ReferFlow
          </span>
          <nav aria-label="Primary">
            <ul className="flex items-center gap-4 text-sm font-medium text-zinc-600 dark:text-zinc-300">
              <li>
                <a className="hover:text-foreground" href="#candidates">
                  Candidates
                </a>
              </li>
              <li>
                <a className="hover:text-foreground" href="#referrers">
                  Referrers
                </a>
              </li>
              {/* Too wide for the 375 px header; the hero has the same links on every screen. */}
              <li className="hidden sm:block">
                <Link className="hover:text-foreground" href="/sign-in">
                  Sign in
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </header>

      <main id="main" className="flex-1">
        <section
          aria-labelledby="hero-title"
          className="mx-auto max-w-5xl px-4 pt-16 pb-12 sm:px-6 sm:pt-24"
        >
          <p className="text-sm font-semibold tracking-wide text-indigo-600 uppercase dark:text-indigo-400">
            Referral &amp; interview collaboration hub
          </p>
          <h1
            id="hero-title"
            className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl"
          >
            Referrals without the scattered DMs and spreadsheets.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-zinc-600 dark:text-zinc-300">
            ReferFlow gives candidates one place to request and track employee referrals, and gives
            referrers a quota-aware queue to review, approve and update them.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#candidates"
              className="inline-flex h-12 items-center justify-center rounded-full bg-indigo-600 px-6 font-medium text-white transition-colors hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              I&rsquo;m looking for a referral
            </a>
            <a
              href="#referrers"
              className="inline-flex h-12 items-center justify-center rounded-full border border-zinc-300 px-6 font-medium transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              I give referrals
            </a>
          </div>
          <p className="mt-4 text-zinc-600 dark:text-zinc-300">
            Ready?{" "}
            <Link
              href="/sign-up"
              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Create an account
            </Link>{" "}
            or{" "}
            <Link
              href="/sign-in"
              className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              sign in
            </Link>
            .
          </p>

          <ol
            aria-label="Request stages"
            className="mt-12 flex flex-wrap items-center gap-2 text-sm font-medium"
          >
            {HAPPY_PATH.map((status, index) => (
              <li key={status} className="flex items-center gap-2">
                <span className="rounded-full bg-zinc-100 px-3 py-1 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                  {STATUS_LABEL[status]}
                </span>
                {index < HAPPY_PATH.length - 1 && (
                  <span aria-hidden="true" className="text-zinc-400">
                    &rarr;
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section
          id="how-it-works"
          aria-labelledby="how-it-works-title"
          className="border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
            <h2 id="how-it-works-title" className="text-3xl font-semibold tracking-tight">
              How it works
            </h2>
            <div className="mt-10 grid gap-10 md:grid-cols-2">
              <StepList id="candidates" title="For candidates" steps={CANDIDATE_STEPS} />
              <StepList id="referrers" title="For referrers" steps={REFERRER_STEPS} />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 dark:border-zinc-800">
        <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-zinc-600 sm:px-6 dark:text-zinc-400">
          <p>
            <span className="font-semibold text-foreground">ReferFlow</span> is a course project.
            Just looking? Try it with a{" "}
            <Link href="/sign-in" className="font-medium text-foreground underline">
              demo account
            </Link>
            .
          </p>
        </div>
      </footer>
    </>
  );
}

function StepList({ id, title, steps }: { id: string; title: string; steps: Step[] }) {
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-20">
      <h3 id={titleId} className="text-xl font-semibold">
        {title}
      </h3>
      <ol className="mt-6 space-y-6">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-4">
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white"
            >
              {index + 1}
            </span>
            <div>
              <h4 className="font-medium">{step.title}</h4>
              <p className="mt-1 leading-7 text-zinc-600 dark:text-zinc-300">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
