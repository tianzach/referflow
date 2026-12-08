import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { attemptSignIn } from "@/lib/auth/sign-in";
import { isDemoEmail } from "@/server/demo-accounts";
import { signInStore } from "@/server/sign-in-store";

/** Thrown when AC3's limit is hit; `code` reaches the sign-in action, nothing else does. */
class RateLimited extends CredentialsSignin {
  code = "rate_limited";
}

/**
 * Sessions are JWTs: Auth.js runs the Credentials provider only with JWT sessions. They last
 * 7 days from sign-in. Page requests don't extend them, because src/proxy.ts only reads the
 * cookie; Auth.js's own GET /api/auth/session would, but nothing in the app calls it.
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
        // AC2 + AC3: the rules live in attemptSignIn; this only maps its answer for Auth.js.
        const result = await attemptSignIn(raw, signInStore, {
          now: new Date(),
          isExempt: isDemoEmail,
        });
        if (result.ok) return result.value;
        if (result.error === "RATE_LIMITED") throw new RateLimited();
        return null;
      },
    }),
  ],
});
