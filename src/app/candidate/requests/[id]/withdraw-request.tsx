"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { withdrawRequestAction } from "../../actions";

/** Withdrawing can't be undone (CLOSED is terminal), so it takes a second, explicit click. */
export function WithdrawRequest({ requestId }: { requestId: string }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <div className="mt-10 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="text-sm font-medium text-red-700 hover:underline dark:text-red-400"
        >
          Withdraw this request
        </button>
      </div>
    );
  }

  return (
    <form
      action={withdrawRequestAction}
      className="mt-10 rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950"
    >
      <input type="hidden" name="requestId" value={requestId} />
      <p className="font-medium text-red-900 dark:text-red-100">Withdraw this request?</p>
      <p className="mt-1 text-sm text-red-800 dark:text-red-200">
        The referrer will no longer see it in their queue. You can&apos;t undo this, but you can
        send a new request later.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <ConfirmButton />
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="inline-flex h-10 items-center rounded-full border border-zinc-300 bg-background px-5 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
        >
          Keep it
        </button>
      </div>
    </form>
  );
}

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-10 items-center rounded-full bg-red-700 px-5 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-60"
    >
      {pending ? "Withdrawing…" : "Yes, withdraw"}
    </button>
  );
}
