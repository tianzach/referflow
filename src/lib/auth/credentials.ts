import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { emailSchema } from "./sign-up-input";

/**
 * A real bcrypt hash (cost 12) of a throwaway string that no account uses. Comparing against it
 * when the email is unknown makes that path cost the same as a wrong password, so response
 * time doesn't reveal which emails have accounts. It is not a secret.
 */
export const DUMMY_PASSWORD_HASH = "$2b$12$IIF5KG2c2D3bgolNLuG0iePPWbWuqK/LCzoxSSM4twrSNSg2De856";

export type StoredUser = {
  id: string;
  name: string | null;
  role: Role;
  passwordHash: string | null;
};
export type AuthenticatedUser = { id: string; name: string | null; role: Role };

/** Data access the check needs, injected so the rule stays pure (CLAUDE.md, decision 1). */
export type CredentialStore = {
  findUserByEmail(email: string): Promise<StoredUser | null>;
  comparePassword(password: string, hash: string): Promise<boolean>;
};

export type CredentialsResult =
  { ok: true; value: AuthenticatedUser } | { ok: false; error: "INVALID_CREDENTIALS" };

const signInSchema = z.object({ email: emailSchema, password: z.string().min(1) });

const INVALID = { ok: false, error: "INVALID_CREDENTIALS" } as const;

/** AC2: check an email + password, giving one answer for every kind of failure. */
export async function verifyCredentials(
  input: unknown,
  store: CredentialStore,
): Promise<CredentialsResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return INVALID;
  const { email, password } = parsed.data;

  const user = await store.findUserByEmail(email);
  const hash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const matches = await store.comparePassword(password, hash);
  if (!user?.passwordHash || !matches) return INVALID;
  return { ok: true, value: { id: user.id, name: user.name, role: user.role } };
}
