import { z } from "zod";
import { Role } from "@/generated/prisma/enums";

/** bcrypt only reads the first 72 bytes of a password, so anything longer is rejected. */
export const MAX_PASSWORD_BYTES = 72;
export const MIN_PASSWORD_LENGTH = 8;
/** bcrypt work factor for every stored password (sign-up and the demo seed). */
export const BCRYPT_COST = 12;

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email."));

const signUpSchema = z.object({
  name: z
    .string("Enter your name.")
    .trim()
    .min(1) // a blank name gets the schema's own message above
    .max(80, "Use at most 80 characters."),
  email: z.string("Enter a valid email.").pipe(emailSchema),
  password: z
    .string("Enter a password.")
    .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
    .refine(
      (password) => new TextEncoder().encode(password).length <= MAX_PASSWORD_BYTES,
      `Use at most ${MAX_PASSWORD_BYTES} bytes (fewer if you use accented letters or emoji).`,
    ),
  role: z.enum([Role.CANDIDATE, Role.REFERRER], "Choose candidate or referrer."),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
const FIELDS = Object.keys(signUpSchema.shape) as (keyof SignUpInput)[];
export type SignUpFieldErrors = Partial<Record<keyof SignUpInput, string>>;
export type SignUpResult =
  { ok: true; value: SignUpInput } | { ok: false; error: { fieldErrors: SignUpFieldErrors } };

/** AC1: validate sign-up input; on failure, one message per invalid field. */
export function parseSignUp(input: unknown): SignUpResult {
  const parsed = signUpSchema.safeParse(input);
  if (parsed.success) return { ok: true, value: parsed.data };
  const fieldErrors: SignUpFieldErrors = {};
  for (const field of FIELDS) {
    const issue = parsed.error.issues.find((candidate) => candidate.path[0] === field);
    if (issue) fieldErrors[field] = issue.message;
  }
  if (Object.keys(fieldErrors).length === 0) {
    for (const field of FIELDS) fieldErrors[field] = "Required.";
  }
  return { ok: false, error: { fieldErrors } };
}
