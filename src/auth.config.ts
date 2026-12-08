import type { NextAuthConfig } from "next-auth";

/**
 * The part of the Auth.js config that needs no database or bcrypt, shared by `src/proxy.ts`
 * (which only decodes the session cookie) and `src/auth.ts` (which adds the Credentials
 * provider). Sessions are JWTs: Auth.js runs the Credentials provider only with JWT sessions.
 */
export const authConfig = {
  pages: { signIn: "/sign-in" },
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  providers: [],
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
} satisfies NextAuthConfig;
