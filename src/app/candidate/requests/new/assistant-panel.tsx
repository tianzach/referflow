"use client";

import { useState, useTransition } from "react";
import { SECONDARY_BUTTON } from "@/components/form-field";
import type { AssistantAuthor } from "@/lib/assistant/mode";
import type { AssistantOutput } from "@/lib/assistant/output";
import { analyzeWithAssistantAction, type AssistantState } from "../../actions";

const PANEL =
  "rounded-xl border border-indigo-200 bg-indigo-50/60 p-5 dark:border-indigo-900 dark:bg-indigo-950/40";
const HEADING = "text-base font-semibold";
const SUBHEADING = "mt-4 text-sm font-semibold";
const MUTED = "text-sm text-zinc-600 dark:text-zinc-300";

/**
 * The AI referral assistant (#50 AC6). It reads the job description from the request form and a
 * background the candidate pastes here, and suggests a note the candidate can copy into the form.
 * Nothing is sent to the referrer: the candidate edits the note and sends the request themselves.
 * The background textarea has no `name`, so it never travels with the request itself.
 * `writtenBy` names the model behind it (#68 AC4); null means the assistant is off.
 */
export function AssistantPanel({
  writtenBy,
  jobDescription,
  onUseBlurb,
}: {
  writtenBy: AssistantAuthor | null;
  jobDescription: string;
  onUseBlurb: (blurb: string) => void;
}) {
  const [background, setBackground] = useState("");
  const [state, setState] = useState<AssistantState | null>(null);
  const [pending, startTransition] = useTransition();

  if (writtenBy === null) {
    return (
      <section aria-labelledby="assistant-heading" className={PANEL}>
        <h2 id="assistant-heading" className={HEADING}>
          AI referral assistant
        </h2>
        <p className={`mt-1 ${MUTED}`}>The AI assistant isn’t turned on for this site.</p>
      </section>
    );
  }

  function analyze() {
    startTransition(async () => {
      setState(await analyzeWithAssistantAction({ jobDescription, background }));
    });
  }

  const fieldErrors = state?.status === "error" ? (state.fieldErrors ?? {}) : {};

  return (
    <section aria-labelledby="assistant-heading" className={PANEL}>
      <h2 id="assistant-heading" className={HEADING}>
        AI referral assistant
      </h2>
      <p className={`mt-1 ${MUTED}`}>
        Paste a short summary of your experience. The assistant compares it with the job description
        above, then suggests a note and what to prepare. Nothing reaches the referrer until you send
        the request.
      </p>
      <label htmlFor="assistant-background" className="mt-4 block text-sm font-medium">
        Your background
      </label>
      <textarea
        id="assistant-background"
        rows={5}
        maxLength={8_000}
        value={background}
        onChange={(event) => setBackground(event.target.value)}
        aria-invalid={fieldErrors.background ? true : undefined}
        aria-describedby="assistant-background-hint"
        className="mt-1 block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
      />
      <p id="assistant-background-hint" className="mt-1 text-xs text-zinc-500">
        Plain text, 50 to 8,000 characters. Your resume link is never sent to the assistant.
        {writtenBy === "Gemini" &&
          " This goes to Google’s Gemini API, and Google may use it to improve its products, so leave out your name, email and phone number."}
      </p>
      {fieldErrors.background && (
        <p className="mt-1 text-sm text-red-700 dark:text-red-300">{fieldErrors.background}</p>
      )}
      {fieldErrors.jobDescription && (
        <p className="mt-1 text-sm text-red-700 dark:text-red-300">
          Job description: {fieldErrors.jobDescription}
        </p>
      )}
      <button
        type="button"
        onClick={analyze}
        disabled={pending}
        className={`mt-3 ${SECONDARY_BUTTON}`}
      >
        {pending ? "Analyzing… this can take a minute" : "Analyze my fit"}
      </button>
      {state?.status === "error" && !state.fieldErrors && (
        <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
          {state.message}
        </p>
      )}
      {state?.status === "ok" && (
        <Analysis value={state.value} writtenBy={writtenBy} onUseBlurb={onUseBlurb} />
      )}
    </section>
  );
}

/** The validated analysis, rendered as text only. */
function Analysis({
  value,
  writtenBy,
  onUseBlurb,
}: {
  value: AssistantOutput;
  writtenBy: AssistantAuthor;
  onUseBlurb: (blurb: string) => void;
}) {
  return (
    <div className="mt-4 border-t border-indigo-200 pt-4 dark:border-indigo-900" aria-live="polite">
      <p className="text-sm">
        <span className="font-semibold">Match score:</span> {value.matchScore} / 100
      </p>
      {value.strengths.length > 0 && <List title="Strengths" items={value.strengths} />}
      {value.gaps.length > 0 && <List title="Gaps to address" items={value.gaps} />}
      <h3 className={SUBHEADING}>Suggested note</h3>
      <p className="mt-1 whitespace-pre-line rounded-lg bg-white p-3 text-sm dark:bg-zinc-900">
        {value.blurb}
      </p>
      <button
        type="button"
        onClick={() => onUseBlurb(value.blurb)}
        className={`mt-2 ${SECONDARY_BUTTON}`}
      >
        Use as my note
      </button>
      <List title="Interview prep checklist" items={value.prepChecklist} ordered />
      <p className="mt-3 text-xs text-zinc-500">
        Written by {writtenBy}. Check it before you use it: it only knows what you pasted.
      </p>
    </div>
  );
}

function List({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <>
      <h3 className={SUBHEADING}>{title}</h3>
      <Tag className={`mt-1 space-y-1 pl-5 text-sm ${ordered ? "list-decimal" : "list-disc"}`}>
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </Tag>
    </>
  );
}
