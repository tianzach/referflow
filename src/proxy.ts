import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { routeAccess } from "@/lib/auth/routes";

// Optimistic check from the session cookie only: no database work here (Next.js Proxy guide).
// Pages and server actions check again on the server with requireUser() and the policy layer.
const { auth } = NextAuth(authConfig);

export default auth((request) => {
  const role = request.auth?.user?.role;
  const decision = routeAccess(
    request.nextUrl.pathname,
    request.nextUrl.search,
    role ? { role } : null,
  );
  if (decision.action === "redirect") {
    return NextResponse.redirect(new URL(decision.to, request.nextUrl));
  }
  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!api/|_next/|favicon\\.ico|.*\\.(?:png|svg|ico|webp|txt)$).*)"],
};
