import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";
import type { Role } from "@/generated/prisma/enums";
import { roleGate } from "@/lib/auth/routes";
import type { SessionUser } from "@/lib/auth/policy";

export type CurrentUser = SessionUser & { name: string | null };

/** The signed-in user from the Auth.js session, or null. Call it inside a <Suspense> boundary. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // Auth.js mints a CSRF token with crypto.getRandomValues() when the visitor has none. Under
  // Cache Components that counts as a prerender-time random value unless the render is already
  // marked request-time, so mark it first.
  await connection();
  const user = (await auth())?.user;
  if (!user?.id || !user.role) return null;
  return { id: user.id, role: user.role, name: user.name ?? null };
}

/**
 * The server-side half of route protection (AC4): proxy.ts only redirects optimistically, so
 * every page that shows user data calls this. With `role`, the other role is sent home.
 */
export async function requireUser(role?: Role): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const decision = roleGate(user, role);
  if (decision.action === "redirect") redirect(decision.to);
  return user;
}
