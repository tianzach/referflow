import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

type FieldText = { name: string; label: string; error?: string; hint?: string };

const CONTROL =
  "mt-1 block w-full rounded-lg border border-zinc-300 bg-background px-3 py-2 shadow-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/30 focus:outline-none aria-invalid:border-red-600 dark:border-zinc-700";

/** The ids that link a control to its hint and error, for aria-describedby. */
function describedBy({ name, error, hint }: FieldText) {
  const id = `field-${name}`;
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return { id, described: described || undefined };
}

/** Label, control, hint and error, with the error announced and linked to the control. */
function Field({ name, label, error, hint, children }: FieldText & { children: ReactNode }) {
  const id = `field-${name}`;
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

/** Labelled input whose error is announced and linked with aria-describedby. */
export function FormField({
  name,
  label,
  error,
  hint,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & FieldText) {
  const { id, described } = describedBy({ name, label, error, hint });
  return (
    <Field name={name} label={label} error={error} hint={hint}>
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        className={CONTROL}
        {...input}
      />
    </Field>
  );
}

/** Labelled multi-line text field, same error and hint wiring as FormField. */
export function TextAreaField({
  name,
  label,
  error,
  hint,
  ...textarea
}: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldText) {
  const { id, described } = describedBy({ name, label, error, hint });
  return (
    <Field name={name} label={label} error={error} hint={hint}>
      <textarea
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        className={CONTROL}
        {...textarea}
      />
    </Field>
  );
}

/** Labelled select, same error and hint wiring as FormField. */
export function SelectField({
  name,
  label,
  error,
  hint,
  children,
  ...select
}: SelectHTMLAttributes<HTMLSelectElement> & FieldText) {
  const { id, described } = describedBy({ name, label, error, hint });
  return (
    <Field name={name} label={label} error={error} hint={hint}>
      <select
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={described}
        className={CONTROL}
        {...select}
      >
        {children}
      </select>
    </Field>
  );
}

export const PRIMARY_BUTTON =
  "inline-flex h-11 w-full items-center justify-center rounded-full bg-indigo-600 px-6 font-medium text-white transition-colors hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-60";
export const SECONDARY_BUTTON =
  "inline-flex h-11 w-full items-center justify-center rounded-full border border-zinc-300 px-6 font-medium transition-colors hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-zinc-700 dark:hover:bg-zinc-900";
