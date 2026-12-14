"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { FormField, PRIMARY_BUTTON, TextAreaField } from "@/components/form-field";
import type { ReferrerProfileForm } from "@/lib/referrals/profile-input";
import { saveProfileAction } from "../actions";

export function ProfileForm({ initial }: { initial: ReferrerProfileForm }) {
  const [state, dispatch, pending] = useActionState(saveProfileAction, undefined);
  const errors = state?.status === "invalid" ? state.fieldErrors : {};
  // After a save the fields remount with the values as stored (trimmed, without duplicates).
  const values = state?.status === "saved" ? state.values : initial;

  // `<form action>` resets the form after every action. Dispatching from onSubmit keeps what the
  // referrer typed when a save is refused, so only the error messages are added.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => dispatch(form));
  }

  return (
    <form
      key={state?.savedAt ?? "initial"}
      method="post"
      onSubmit={onSubmit}
      className="mt-8 space-y-5"
      noValidate
    >
      <FormField
        name="headline"
        label="Headline"
        maxLength={120}
        defaultValue={values.headline}
        hint="Optional. Candidates see it when they choose a referrer."
        error={errors.headline}
      />
      <TextAreaField
        name="companies"
        label="Companies"
        rows={5}
        defaultValue={values.companies}
        hint="One per line, spelled the way candidates should see it. Up to 20."
        error={errors.companies}
      />
      <FormField
        name="monthlyQuota"
        label="Monthly quota"
        type="number"
        inputMode="numeric"
        min={1}
        max={50}
        required
        defaultValue={values.monthlyQuota}
        hint="How many requests you can approve or refer in a calendar month (UTC), from 1 to 50."
        error={errors.monthlyQuota}
      />
      <div className="flex items-start gap-3">
        <input
          id="field-acceptingRequests"
          name="acceptingRequests"
          type="checkbox"
          defaultChecked={values.acceptingRequests}
          aria-describedby="field-acceptingRequests-hint"
          className="mt-1 size-4 rounded border-zinc-300 accent-indigo-600"
        />
        <div>
          <label htmlFor="field-acceptingRequests" className="text-sm font-medium">
            Accepting requests
          </label>
          <p id="field-acceptingRequests-hint" className="text-sm text-zinc-600 dark:text-zinc-400">
            When this is off, candidates can&rsquo;t send you new requests. Requests you already
            have stay as they are.
          </p>
        </div>
      </div>
      {state?.status === "saved" && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        >
          Saved.
        </p>
      )}
      <button type="submit" className={PRIMARY_BUTTON} disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
