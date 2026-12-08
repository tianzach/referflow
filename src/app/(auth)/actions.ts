"use server";

import bcrypt from "bcryptjs";
import { CredentialsSignin } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";
import { Prisma } from "@/generated/prisma/client";
import { Role } from "@/generated/prisma/enums";
import { homeFor, safeCallbackUrl } from "@/lib/auth/routes";
import {
  BCRYPT_COST,
  emailSchema,
  parseSignUp,
  type SignUpFieldErrors,
} from "@/lib/auth/sign-up-input";
import { db } from "@/lib/db";
import { DEMO_ACCOUNTS, isDemoEmail } from "@/server/demo-accounts";

export type SignUpState =
  | { fieldErrors: SignUpFieldErrors; values: { name: string; email: string; role: string } }
  | undefined;

export type SignInState = { error: string; email: string } | undefined;

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value : "");

/** AC5: create the account, then sign in and go home. Validation happens in parseSignUp (AC1). */
export async function signUpAction(_previous: SignUpState, form: FormData): Promise<SignUpState> {
  const input = {
    name: text(form.get("name")),
    email: text(form.get("email")),
    password: text(form.get("password")),
    role: text(form.get("role")),
  };
  const values = { name: input.name, email: input.email, role: input.role };
  const parsed = parseSignUp(input);
  if (!parsed.ok) return { fieldErrors: parsed.error.fieldErrors, values };

  const { name, email, password, role } = parsed.value;
  if (isDemoEmail(email)) {
    return {
      fieldErrors: { email: "That address belongs to a demo account. Use your own." },
      values,
    };
  }
  try {
    // Failed sign-ins are logged for emails without an account too (AC3). Drop them in the same
    // transaction, so a new account isn't born rate-limited. If the email is taken, the unique
    // constraint rolls this back and that account's log is untouched.
    await db.$transaction([
      db.signInAttempt.deleteMany({ where: { email } }),
      db.user.create({
        data: {
          name,
          email,
          role,
          passwordHash: await bcrypt.hash(password, BCRYPT_COST),
          // A referrer starts with an empty profile; companies and quota are set on /referrer.
          ...(role === Role.REFERRER ? { referrerProfile: { create: { companies: [] } } } : {}),
        },
      }),
    ]);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        fieldErrors: { email: "An account with this email already exists. Sign in instead." },
        values,
      };
    }
    throw error;
  }

  // The account exists now; if signing in still fails, send the user to sign in by hand.
  if (await credentialsSignIn(email, password)) redirect("/sign-in");
  redirect(homeFor(role));
}

/** Sign in and go to a safe callbackUrl, or home. One message for every credential failure. */
export async function signInAction(_previous: SignInState, form: FormData): Promise<SignInState> {
  const email = text(form.get("email"));
  const password = text(form.get("password"));
  const callbackUrl = text(form.get("callbackUrl"));
  const failure = await credentialsSignIn(email, password);
  if (failure) return { error: failure, email };

  const normalized = emailSchema.parse(email);
  const user = await db.user.findUniqueOrThrow({
    where: { email: normalized },
    select: { role: true },
  });
  redirect(safeCallbackUrl(callbackUrl, homeFor(user.role)));
}

/** AC7: sign in as a seeded demo account. The password stays on the server. */
export async function demoSignInAction(form: FormData): Promise<void> {
  const role = text(form.get("role")) === Role.REFERRER ? Role.REFERRER : Role.CANDIDATE;
  const password = process.env.DEMO_PASSWORD;
  if (!password) redirect("/sign-in?demo=unavailable");
  const failure = await credentialsSignIn(DEMO_ACCOUNTS[role].email, password);
  if (failure) redirect("/sign-in?demo=unavailable");
  redirect(homeFor(role));
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
}

/** Run the Credentials provider; return a user-facing message on failure, or null. */
async function credentialsSignIn(email: string, password: string): Promise<string | null> {
  try {
    await signIn("credentials", { email, password, redirect: false });
    return null;
  } catch (error) {
    // Only a refused sign-in gets a form message. Anything else (the database being down, say)
    // is rethrown, so an outage doesn't read as a wrong password.
    if (error instanceof CredentialsSignin) {
      return error.code === "rate_limited"
        ? "Too many failed attempts for this email. Wait up to 15 minutes, then try again."
        : "Email or password is incorrect.";
    }
    throw error;
  }
}
