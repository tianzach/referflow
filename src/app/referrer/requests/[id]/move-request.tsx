"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { TextAreaField } from "@/components/form-field";
import { STATUS_LABELS } from "@/components/status-badge";
import { RequestStatus } from "@/generated/prisma/enums";
import { moveRequestAction } from "../../actions";

/** Button text per target status. No move leads back to PENDING, so it has none. */
const MOVE_LABELS: Partial<Record<RequestStatus, string>> = {
  [RequestStatus.APPROVED]: "Approve",
  [RequestStatus.DECLINED]: "Decline",
  [RequestStatus.REFERRED]: "Mark as referred",
  [RequestStatus.INTERVIEWING]: "Mark as interviewing",
  [RequestStatus.OFFER]: "Mark as offer",
  [RequestStatus.CLOSED]: "Close",
};

const FORWARD =
  "inline-flex h-10 items-center rounded-full bg-indigo-600 px-5 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60";
const ENDING =
  "inline-flex h-10 items-center rounded-full border border-zinc-300 bg-background px-5 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900";

/**
 * One button per move the status machine allows (#35 AC1), sharing a reason field that the
 * candidate sees (AC3, AC4). The page keys this by status, so it starts fresh after each move.
 */
export function MoveRequest({
  requestId,
  moves,
}: {
  requestId: string;
  moves: readonly RequestStatus[];
}) {
  const [state, dispatch, pending] = useActionState(moveRequestAction, undefined);

  // Dispatching from onSubmit keeps the typed reason when a move is refused (`<form action>`
  // would reset it), and passing the submitter adds the clicked button's `to` to the form data.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const form = new FormData(event.currentTarget, submitter);
    startTransition(() => dispatch(form));
  }

  return (
    <form method="post" onSubmit={onSubmit} className="mt-3 space-y-4" noValidate>
      <input type="hidden" name="requestId" value={requestId} />
      {state?.formError && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {state.formError}
        </p>
      )}
      <TextAreaField
        name="reason"
        label="Reason"
        rows={3}
        maxLength={500}
        hint="The candidate sees this reason on their request page, so keep private thoughts out of it. Required to decline."
        error={state?.reasonError}
      />
      <div className="flex flex-wrap gap-3">
        {moves.map((move) => (
          <button
            key={move}
            type="submit"
            name="to"
            value={move}
            disabled={pending}
            className={
              move === RequestStatus.DECLINED || move === RequestStatus.CLOSED ? ENDING : FORWARD
            }
          >
            {MOVE_LABELS[move] ?? STATUS_LABELS[move]}
          </button>
        ))}
      </div>
    </form>
  );
}
