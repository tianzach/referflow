import { describe, expect, it } from "vitest";
import { canReach, isTestEmail } from "./sandbox";

describe("AC1: isTestEmail is true only for domains reserved for testing", () => {
  it.each([
    "candidate.demo@example.com",
    "e2e-cand-1@example.net",
    "someone@example.org",
    "a@mail.example.com",
    "a@deep.sub.example.org",
    "a@anything.test",
    "a@host.example",
    "a@nowhere.invalid",
    "a@box.localhost",
    "a@test",
    "a@example",
    "a@localhost",
  ])("%s is a test account", (email) => {
    expect(isTestEmail(email)).toBe(true);
  });

  it.each(["A@EXAMPLE.COM", "a@Mail.Example.Org", "a@Anything.TEST"])(
    "%s is a test account whatever the case",
    (email) => {
      expect(isTestEmail(email)).toBe(true);
    },
  );

  it.each([
    "jane@gmail.com",
    "sam@stripe.com",
    "a@notexample.com",
    "a@examples.com",
    "a@example.co",
    "a@example.com.evil.io",
    "a@test.com",
    "a@contest",
    "a@mytest.dev",
    "example.com@gmail.com",
  ])("%s is a real account", (email) => {
    expect(isTestEmail(email)).toBe(false);
  });

  it("reads the domain after the last @, so a test domain in the local part doesn't count", () => {
    expect(isTestEmail("a@example.com@gmail.com")).toBe(false);
    expect(isTestEmail("a@gmail.com@example.com")).toBe(true);
  });

  it("treats a string without an @ as a real account, even a reserved domain on its own", () => {
    expect(isTestEmail("not-an-email")).toBe(false);
    expect(isTestEmail("")).toBe(false);
    expect(isTestEmail("example.com")).toBe(false);
  });
});

describe("AC1: canReach keeps test and real accounts apart", () => {
  it("lets a test candidate reach a test referrer", () => {
    expect(canReach("e2e-cand@example.com", "referrer.demo@example.com")).toBe(true);
  });

  it("lets a real candidate reach a real referrer", () => {
    expect(canReach("jane@gmail.com", "sam@stripe.com")).toBe(true);
  });

  it("keeps a real candidate away from the demo referrer", () => {
    expect(canReach("jane@gmail.com", "referrer.demo@example.com")).toBe(false);
  });

  it("keeps the demo candidate away from a real referrer", () => {
    expect(canReach("candidate.demo@example.com", "sam@stripe.com")).toBe(false);
  });
});
