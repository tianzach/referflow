import bcrypt from "bcryptjs";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyCredentials } from "@/lib/auth/credentials";
import { SIGN_IN_LIMIT, checkSignInRate } from "@/lib/auth/rate-limit";
import { emailSchema } from "@/lib/auth/sign-up-input";
import { db } from "@/lib/db";
import { isDemoEmail } from "@/server/demo-accounts";

/** Thrown when AC3's limit is hit; `code` reaches the sign-in action, nothing else does. */
class RateLimited extends CredentialsSignin {
  code = "rate_limited";
}

/**
 * Sessions are JWTs: Auth.js runs the Credentials provider only with JWT sessions. They last
 * 7 days from sign-in; src/proxy.ts only reads the cookie, so requests don't extend them.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: "/sign-in" },
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  callbacks: {
    jwt({ token, user }) {
      if (user?.id && user.role) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id;
      session.user.role = token.role;
      return session;
    },
  },
  providers: [
    Credentials({
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(raw) {
        const email = emailSchema.safeParse(raw?.email);
        if (!email.success) return null;

        // AC3: count recent failures for this email before checking the password.
        const limited = !isDemoEmail(email.data);
        if (limited) {
          const since = new Date(Date.now() - SIGN_IN_LIMIT.windowMs);
          const failures = await db.signInAttempt.findMany({
            where: { email: email.data, createdAt: { gte: since } },
            select: { createdAt: true },
          });
          const failedAt = failures.map((failure) => failure.createdAt);
          if (!checkSignInRate(failedAt, new Date()).ok) throw new RateLimited();
        }

        // AC2: one answer for unknown email, wrong password and password-less accounts.
        const result = await verifyCredentials(raw, {
          findUserByEmail: (address) =>
            db.user.findUnique({
              where: { email: address },
              select: { id: true, name: true, role: true, passwordHash: true },
            }),
          comparePassword: (password, hash) => bcrypt.compare(password, hash),
        });
        if (!result.ok) {
          if (limited) await db.signInAttempt.create({ data: { email: email.data } });
          return null;
        }
        if (limited) await db.signInAttempt.deleteMany({ where: { email: email.data } });
        return { ...result.value, email: email.data };
      },
    }),
  ],
});
