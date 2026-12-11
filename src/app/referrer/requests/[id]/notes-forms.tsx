"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { FormField, TextAreaField } from "@/components/form-field";
import { addFeedbackAction, addNoteAction } from "../../actions";

const BUTTON =
  "inline-flex h-10 items-center rounded-full bg-indigo-600 px-5 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60";

/**
 * Dispatch from onSubmit, so a refused save keeps what was typed (`<form action>` would reset
 * it). Each form is keyed by its last successful save, so it clears only then.
 */
function submitWith(dispatch: (form: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => dispatch(form));
  };
}

/** #36 AC2: add a private note. Only its author ever sees it. */
export function NoteForm({ requestId }: { requestId: string }) {
  const [state, dispatch, pending] = useActionState(addNoteAction, undefined);
  return (
    <form
      key={state?.savedAt ?? "initial"}
      method="post"
      onSubmit={submitWith(dispatch)}
      className="mt-3 space-y-3"
      noValidate
    >
      <input type="hidden" name="requestId" value={requestId} />
      <TextAreaField name="note" label="Note" rows={3} maxLength={5000} error={state?.error} />
      <button type="submit" disabled={pending} className={BUTTON}>
        {pending ? "Adding…" : "Add note"}
      </button>
    </form>
  );
}

/** #36 AC4: add interview feedback for a round. The candidate sees it. */
export function FeedbackForm({ requestId, nextRound }: { requestId: string; nextRound: number }) {
  const [state, dispatch, pending] = useActionState(addFeedbackAction, undefined);
  const errors = state?.fieldErrors ?? {};
  return (
    <form
      key={state?.savedAt ?? "initial"}
      method="post"
      onSubmit={submitWith(dispatch)}
      className="mt-3 space-y-3"
      noValidate
    >
      <input type="hidden" name="requestId" value={requestId} />
      {state?.error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {state.error}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <FormField
          name="round"
          label="Round"
          type="number"
          inputMode="numeric"
          min={1}
          max={20}
          defaultValue={String(nextRound)}
          error={errors.round}
        />
        <FormField
          name="title"
          label="Title"
          maxLength={120}
          placeholder="Phone screen"
          error={errors.title}
        />
      </div>
      <TextAreaField
        name="feedback"
        label="Feedback"
        rows={4}
        maxLength={5000}
        error={errors.body}
      />
      <button type="submit" disabled={pending} className={BUTTON}>
        {pending ? "Adding…" : "Add feedback"}
      </button>
    </form>
  );
}
