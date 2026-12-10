"use client";

import { useSearchParams } from "next/navigation";
import { useActionState } from "react";
import { FormField, PRIMARY_BUTTON } from "@/components/form-field";
import { signInAction } from "../actions";

export function SignInForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState(signInAction, undefined);
  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="callbackUrl" value={params.get("callbackUrl") ?? ""} />
      {state?.error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {state.error}
        </p>
      )}
      <FormField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state?.email}
      />
      <FormField
        name="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        required
      />
      <button type="submit" className={PRIMARY_BUTTON} disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export function DemoUnavailableNotice() {
  const params = useSearchParams();
  if (params.get("demo") !== "unavailable") return null;
  return (
    <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
      The demo accounts aren&rsquo;t set up on this deployment yet.
    </p>
  );
}
