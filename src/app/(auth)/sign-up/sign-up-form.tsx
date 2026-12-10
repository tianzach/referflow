"use client";

import { useActionState } from "react";
import { FormField, PRIMARY_BUTTON } from "@/components/form-field";
import { Role } from "@/generated/prisma/enums";
import { signUpAction } from "../actions";

const ROLES = [
  { value: Role.CANDIDATE, label: "I'm looking for referrals", hint: "Send and track requests" },
  { value: Role.REFERRER, label: "I give referrals", hint: "Review requests within a quota" },
] as const;

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUpAction, undefined);
  const errors = state?.fieldErrors ?? {};
  const selectedRole = state?.values.role || Role.CANDIDATE;
  return (
    <form action={action} className="space-y-5" noValidate>
      <fieldset aria-describedby={errors.role ? "field-role-error" : undefined}>
        <legend className="text-sm font-medium">I am…</legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {ROLES.map((role) => (
            <label
              key={role.value}
              className="flex cursor-pointer gap-3 rounded-lg border border-zinc-300 p-3 has-checked:border-indigo-600 has-checked:bg-indigo-50 dark:border-zinc-700 dark:has-checked:bg-indigo-950"
            >
              <input
                type="radio"
                name="role"
                value={role.value}
                defaultChecked={selectedRole === role.value}
                className="mt-1 accent-indigo-600"
              />
              <span>
                <span className="block text-sm font-medium">{role.label}</span>
                <span className="block text-sm text-zinc-600 dark:text-zinc-400">{role.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.role && (
          <p id="field-role-error" className="mt-1 text-sm text-red-700 dark:text-red-400">
            {errors.role}
          </p>
        )}
      </fieldset>
      <FormField
        name="name"
        label="Name"
        autoComplete="name"
        required
        maxLength={80}
        defaultValue={state?.values.name}
        error={errors.name}
      />
      <FormField
        name="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state?.values.email}
        error={errors.email}
      />
      <FormField
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        error={errors.password}
      />
      <button type="submit" className={PRIMARY_BUTTON} disabled={pending}>
        {pending ? "Creating your account…" : "Create account"}
      </button>
    </form>
  );
}
