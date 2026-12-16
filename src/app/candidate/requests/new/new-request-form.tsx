"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { FormField, PRIMARY_BUTTON, SelectField, TextAreaField } from "@/components/form-field";
import type { AssistantAuthor } from "@/lib/assistant/mode";
import type { OpenReferrer } from "@/server/candidate-requests";
import { submitRequestAction } from "../../actions";
import { AssistantPanel } from "./assistant-panel";

export function NewRequestForm({
  referrers,
  assistantBy,
}: {
  referrers: OpenReferrer[];
  assistantBy: AssistantAuthor | null;
}) {
  const [state, dispatch, pending] = useActionState(submitRequestAction, undefined);
  const errors = state?.fieldErrors ?? {};

  // Controlled, so the assistant can read the job description and fill in the note (#50 AC6).
  const [jobDescription, setJobDescription] = useState("");
  const [candidateNote, setCandidateNote] = useState("");

  // The company list depends on the chosen referrer, so both selects are controlled.
  const [referrerId, setReferrerId] = useState("");
  const [company, setCompany] = useState("");
  const referrer = referrers.find((option) => option.id === referrerId);

  // `<form action>` resets the form after every action, and React doesn't restore a controlled
  // select after that reset. Dispatching from onSubmit keeps what the candidate typed, so a
  // refused submission only adds the error messages.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => dispatch(form));
  }

  return (
    // method="post": a submit before hydration must not put the resume link and note in a URL.
    <form method="post" onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
      {state?.formError && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {state.formError}
        </p>
      )}
      <SelectField
        name="referrerId"
        label="Referrer"
        required
        value={referrerId}
        onChange={(event) => {
          setReferrerId(event.target.value);
          setCompany("");
        }}
        hint={referrer?.headline ?? undefined}
        error={errors.referrerId}
      >
        <option value="">Choose a referrer…</option>
        {referrers.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name} ({option.companies.join(", ")})
          </option>
        ))}
      </SelectField>
      <SelectField
        name="company"
        label="Company"
        required
        disabled={!referrer}
        value={company}
        onChange={(event) => setCompany(event.target.value)}
        hint={referrer ? undefined : "Choose a referrer first."}
        error={errors.company}
      >
        <option value="">Choose a company…</option>
        {referrer?.companies.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </SelectField>
      <FormField
        name="roleTitle"
        label="Role title"
        required
        maxLength={120}
        placeholder="Software Engineer, New Grad"
        error={errors.roleTitle}
      />
      <TextAreaField
        name="jobDescription"
        label="Job description"
        required
        rows={8}
        minLength={50}
        maxLength={20_000}
        hint="Paste the full posting, at least 50 characters."
        error={errors.jobDescription}
        value={jobDescription}
        onChange={(event) => setJobDescription(event.target.value)}
      />
      <AssistantPanel
        writtenBy={assistantBy}
        jobDescription={jobDescription}
        onUseBlurb={setCandidateNote}
      />
      <FormField
        name="jobUrl"
        label="Job posting link"
        type="url"
        required
        inputMode="url"
        placeholder="https://"
        error={errors.jobUrl}
      />
      <FormField
        name="resumeUrl"
        label="Resume link"
        type="url"
        required
        inputMode="url"
        placeholder="https://"
        hint="A link the referrer can open, such as a shared PDF."
        error={errors.resumeUrl}
      />
      <TextAreaField
        name="candidateNote"
        label="Note to the referrer (optional)"
        rows={3}
        maxLength={1000}
        error={errors.candidateNote}
        value={candidateNote}
        onChange={(event) => setCandidateNote(event.target.value)}
      />
      <button type="submit" className={PRIMARY_BUTTON} disabled={pending}>
        {pending ? "Sending…" : "Send request"}
      </button>
    </form>
  );
}
