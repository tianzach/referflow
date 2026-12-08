import { getToken, type JWT } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";
import { routeAccess } from "@/lib/auth/routes";

/**
 * AC4's optimistic route check, from the session cookie alone: no database work and no cookie
 * writes. It doesn't use the Auth.js proxy wrapper, which re-issues the session cookie on every
 * request: a router prefetch sent before sign-out and answered after it signed the user back in.
 * Pages and server actions check again on the server with requireUser() and the policy layer.
 */
export default async function proxy(request: NextRequest) {
  const token = await sessionToken(request);
  const decision = routeAccess(
    request.nextUrl.pathname,
    request.nextUrl.search,
    token?.role ? { role: token.role } : null,
  );
  if (decision.action === "redirect") {
    return NextResponse.redirect(new URL(decision.to, request.nextUrl));
  }
  return NextResponse.next();
}

/**
 * Decode (and expiry-check) the session JWT. Auth.js names the cookie `__Secure-…` on HTTPS, and
 * behind a TLS-terminating proxy the request URL can still say http, so look for both names.
 */
async function sessionToken(request: NextRequest): Promise<JWT | null> {
  for (const secureCookie of [true, false]) {
    const token = await getToken({ req: request, secret: process.env.AUTH_SECRET, secureCookie });
    if (token) return token;
  }
  return null;
}

export const config = {
  matcher: ["/((?!api/|_next/|favicon\\.ico|.*\\.(?:png|svg|ico|webp|txt)$).*)"],
};
