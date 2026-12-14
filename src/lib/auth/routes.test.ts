import { describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { homeFor, roleGate, routeAccess, safeCallbackUrl } from "./routes";

const candidate = { role: Role.CANDIDATE };
const referrer = { role: Role.REFERRER };

describe("AC4: decides route access from the session role", () => {
  it("sends each role to its own home", () => {
    expect(homeFor(Role.CANDIDATE)).toBe("/candidate");
    expect(homeFor(Role.REFERRER)).toBe("/referrer");
  });

  it.each(["/", "/about", "/candidates", "/referrerx", "/api/health"])(
    "lets anyone through to public path %s",
    (path) => {
      for (const user of [null, candidate, referrer]) {
        expect(routeAccess(path, "", user)).toEqual({ action: "allow" });
      }
    },
  );

  it.each([
    ["/candidate", candidate],
    ["/candidate/requests/r1", candidate],
    ["/referrer", referrer],
    ["/referrer/queue", referrer],
  ] as const)("lets the right role into %s", (path, user) => {
    expect(routeAccess(path, "", user)).toEqual({ action: "allow" });
  });

  it("sends a signed-out visitor to sign-in, keeping the path and query as callbackUrl", () => {
    expect(routeAccess("/candidate/requests/r1", "?tab=feedback", null)).toEqual({
      action: "redirect",
      to: "/sign-in?callbackUrl=%2Fcandidate%2Frequests%2Fr1%3Ftab%3Dfeedback",
    });
    expect(routeAccess("/referrer", "", null)).toEqual({
      action: "redirect",
      to: "/sign-in?callbackUrl=%2Freferrer",
    });
  });

  it("sends a user in the other role's area to their own home", () => {
    expect(routeAccess("/referrer/queue", "", candidate)).toEqual({
      action: "redirect",
      to: "/candidate",
    });
    expect(routeAccess("/candidate", "", referrer)).toEqual({
      action: "redirect",
      to: "/referrer",
    });
  });

  it.each(["/sign-in", "/sign-up"])("lets signed-out visitors open %s", (path) => {
    expect(routeAccess(path, "", null)).toEqual({ action: "allow" });
  });

  it.each(["/sign-in", "/sign-up"])("sends a signed-in user away from %s to home", (path) => {
    expect(routeAccess(path, "", candidate)).toEqual({ action: "redirect", to: "/candidate" });
    expect(routeAccess(path, "", referrer)).toEqual({ action: "redirect", to: "/referrer" });
  });

  // The server-side half: requireUser() asks roleGate where a signed-in user may not go.
  it("lets any signed-in user through when a page needs no particular role", () => {
    expect(roleGate({ role: Role.CANDIDATE })).toEqual({ action: "allow" });
    expect(roleGate({ role: Role.REFERRER })).toEqual({ action: "allow" });
  });

  it("lets the required role through and sends the other role home", () => {
    expect(roleGate({ role: Role.REFERRER }, Role.REFERRER)).toEqual({ action: "allow" });
    expect(roleGate({ role: Role.CANDIDATE }, Role.REFERRER)).toEqual({
      action: "redirect",
      to: "/candidate",
    });
    expect(roleGate({ role: Role.REFERRER }, Role.CANDIDATE)).toEqual({
      action: "redirect",
      to: "/referrer",
    });
  });
});

describe("AC4 (security): callbackUrl only accepts same-site paths", () => {
  it.each(["/candidate", "/referrer/queue?status=PENDING", "/candidate/requests/r1#feedback"])(
    "keeps the same-site path %s",
    (path) => {
      expect(safeCallbackUrl(path, "/candidate")).toBe(path);
    },
  );

  it.each([
    "https://evil.example/phish",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "javascript:alert(1)",
    "candidate",
    "",
    "/sign-in",
    "/sign-in?callbackUrl=%2Fcandidate",
    "/sign-up",
    "/%2F%2Fevil.example",
    // The URL parser strips tabs and newlines, and "/./" collapses: each becomes "//evil.example".
    "/\t/evil.example",
    "/\n/evil.example",
    "/.//evil.example",
    "/candidate/..//evil.example",
    // Malformed percent-encoding: decodeURIComponent throws on it.
    "/candidate%E0%A4%A",
    // Found by the #56 property test: once the parser strips the tab or newline, "//" has an empty
    // host, and the URL parser throws instead of parsing. Each of these gets past the decode step.
    "/\t/",
    "/\n/",
    "/\r/",
    "/\t/\t",
    "/\r/?a",
  ])("falls back to home for %j", (raw) => {
    expect(safeCallbackUrl(raw, "/referrer")).toBe("/referrer");
  });

  it("returns the parsed path rather than the raw string", () => {
    expect(safeCallbackUrl("/candidate/./requests/../requests?tab=all", "/x")).toBe(
      "/candidate/requests?tab=all",
    );
  });

  it("falls back to home when there is no callbackUrl", () => {
    expect(safeCallbackUrl(null, "/candidate")).toBe("/candidate");
    expect(safeCallbackUrl(undefined, "/candidate")).toBe("/candidate");
  });
});
