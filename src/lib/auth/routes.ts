import { Role } from "@/generated/prisma/enums";

/** Who may enter each role area. Anything outside these prefixes is public. */
const AREAS: ReadonlyArray<{ prefix: string; role: Role }> = [
  { prefix: "/candidate", role: Role.CANDIDATE },
  { prefix: "/referrer", role: Role.REFERRER },
];
const AUTH_PAGES = ["/sign-in", "/sign-up"];

export type RouteDecision = { action: "allow" } | { action: "redirect"; to: string };

const ALLOW: RouteDecision = { action: "allow" };
const redirectTo = (to: string): RouteDecision => ({ action: "redirect", to });

/** `/candidate` matches `/candidate` and `/candidate/…`, never `/candidates`. */
function within(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function homeFor(role: Role): "/candidate" | "/referrer" {
  return role === Role.REFERRER ? "/referrer" : "/candidate";
}

/**
 * AC4: the optimistic route check `src/proxy.ts` runs on every request, from the role in the
 * session cookie. Pages and actions check again on the server; this only decides redirects.
 */
export function routeAccess(
  pathname: string,
  search: string,
  user: { role: Role } | null,
): RouteDecision {
  if (AUTH_PAGES.some((page) => within(pathname, page))) {
    return user ? redirectTo(homeFor(user.role)) : ALLOW;
  }
  const area = AREAS.find(({ prefix }) => within(pathname, prefix));
  if (!area) return ALLOW;
  if (!user) return redirectTo(`/sign-in?callbackUrl=${encodeURIComponent(pathname + search)}`);
  return user.role === area.role ? ALLOW : redirectTo(homeFor(user.role));
}

/**
 * AC4, the server-side half: may a signed-in user see a page that needs `required`? requireUser()
 * calls this on every page, because proxy.ts's redirect is only optimistic.
 */
export function roleGate(user: { role: Role }, required?: Role): RouteDecision {
  if (!required || user.role === required) return ALLOW;
  return redirectTo(homeFor(user.role));
}

const PROBE_ORIGIN = "http://referflow.invalid";

/**
 * AC4 (security): where to go after sign-in. Only a same-site path is kept, so `callbackUrl`
 * can't be used as an open redirect. Anything else, including the auth pages, falls back.
 */
export function safeCallbackUrl(raw: string | null | undefined, fallback: string): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.includes("\\")) return fallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return fallback;
  }
  if (decoded.startsWith("//") || decoded.includes("\\")) return fallback;
  let url: URL;
  try {
    url = new URL(raw, PROBE_ORIGIN);
  } catch {
    // The parser strips tabs and newlines, so "/\r/" becomes "//" with an empty host, which it
    // rejects (#56). A callbackUrl it can't parse is never a place to send the user.
    return fallback;
  }
  if (url.origin !== PROBE_ORIGIN) return fallback;
  // "/.//evil.example" stays on this origin but its path is "//evil.example", which a browser
  // or router could later read as protocol-relative. Return the parsed path, never the raw text.
  if (url.pathname.startsWith("//")) return fallback;
  if (AUTH_PAGES.some((page) => within(url.pathname, page))) return fallback;
  return url.pathname + url.search + url.hash;
}
