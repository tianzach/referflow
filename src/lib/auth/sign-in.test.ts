import { describe, expect, it, vi } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { attemptSignIn, type SignInStore } from "./sign-in";

const T0 = new Date("2026-12-07T12:00:00Z");
const minutes = (n: number) => new Date(T0.getTime() + n * 60_000);
const ADA = { id: "u1", name: "Ada", role: Role.CANDIDATE, passwordHash: "hash-of-correct-horse" };
const right = { email: "ada@example.com", password: "correct horse" };
const wrong = { email: "ada@example.com", password: "wrong horse" };

/**
 * An in-memory attempt log with Ada as the only user. Every call yields to the event loop, and
 * the password check takes a few milliseconds, like bcrypt, so parallel attempts interleave.
 */
function fakeStore() {
  const attempts: { id: string; email: string; at: Date }[] = [];
  let nextId = 1;
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const store = {
    findUserByEmail: vi.fn(async (email: string) => {
      await tick();
      return email === "ada@example.com" ? ADA : null;
    }),
    comparePassword: vi.fn(async (password: string, hash: string) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return hash === ADA.passwordHash && password === "correct horse";
    }),
    recordAttempt: vi.fn(async (email: string, at: Date) => {
      await tick();
      const id = `a${nextId++}`;
      attempts.push({ id, email, at });
      return id;
    }),
    attemptsSince: vi.fn(async (email: string, since: Date, exceptId: string) => {
      await tick();
      return attempts
        .filter((a) => a.email === email && a.at >= since && a.id !== exceptId)
        .map((a) => a.at);
    }),
    forgetAttempt: vi.fn(async (id: string) => {
      await tick();
      attempts.splice(0, attempts.length, ...attempts.filter((a) => a.id !== id));
    }),
    clearAttempts: vi.fn(async (email: string) => {
      await tick();
      attempts.splice(0, attempts.length, ...attempts.filter((a) => a.email !== email));
    }),
  } satisfies SignInStore;
  return { store, attempts };
}

async function failTimes(store: SignInStore, n: number, now: Date, input = wrong) {
  for (let i = 0; i < n; i++) {
    expect(await attemptSignIn(input, store, { now })).toEqual({
      ok: false,
      error: "INVALID_CREDENTIALS",
    });
  }
}

describe("AC3: failed sign-ins are rate-limited per email, even when attempts arrive together", () => {
  it("signs in with the right password and returns the user", async () => {
    const { store } = fakeStore();
    expect(await attemptSignIn(right, store, { now: T0 })).toEqual({
      ok: true,
      value: { id: "u1", name: "Ada", role: Role.CANDIDATE },
    });
  });

  it("refuses the 6th attempt after 5 failures, even with the right password", async () => {
    const { store } = fakeStore();
    await failTimes(store, 5, T0);
    expect(await attemptSignIn(right, store, { now: minutes(1) })).toEqual({
      ok: false,
      error: "RATE_LIMITED",
      retryAt: minutes(15),
    });
  });

  it("lets at most 5 of 20 parallel wrong guesses reach the password check", async () => {
    const { store } = fakeStore();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => attemptSignIn(wrong, store, { now: T0 })),
    );
    expect(store.comparePassword.mock.calls.length).toBeLessThanOrEqual(5);
    expect(
      results.filter((r) => !r.ok && r.error === "RATE_LIMITED").length,
    ).toBeGreaterThanOrEqual(15);
  });

  it("counts failures for an unknown email the same way, so the limit reveals nothing", async () => {
    const { store } = fakeStore();
    const nobody = { email: "nobody@example.com", password: "whatever1" };
    await failTimes(store, 5, T0, nobody);
    const sixth = await attemptSignIn(nobody, store, { now: minutes(1) });
    expect(sixth).toMatchObject({ ok: false, error: "RATE_LIMITED" });
  });

  it("doesn't let refused attempts extend the lockout", async () => {
    const { store } = fakeStore();
    await failTimes(store, 5, T0);
    for (let i = 0; i < 5; i++) {
      const refused = await attemptSignIn(wrong, store, { now: minutes(10) });
      expect(refused).toMatchObject({ error: "RATE_LIMITED" });
    }
    expect(await attemptSignIn(right, store, { now: minutes(15) })).toMatchObject({ ok: true });
  });

  it("clears the email's failures once it signs in", async () => {
    const { store, attempts } = fakeStore();
    await failTimes(store, 4, T0);
    expect(await attemptSignIn(right, store, { now: T0 })).toMatchObject({ ok: true });
    expect(attempts).toEqual([]);
    await failTimes(store, 4, minutes(1));
    expect(await attemptSignIn(right, store, { now: minutes(2) })).toMatchObject({ ok: true });
  });

  it("skips the limit, and records nothing, for exempt emails", async () => {
    const { store, attempts } = fakeStore();
    const isExempt = (email: string) => email === "ada@example.com";
    for (let i = 0; i < 8; i++) {
      expect(await attemptSignIn(wrong, store, { now: T0, isExempt })).toMatchObject({
        error: "INVALID_CREDENTIALS",
      });
    }
    expect(await attemptSignIn(right, store, { now: T0, isExempt })).toMatchObject({ ok: true });
    expect(store.recordAttempt).not.toHaveBeenCalled();
    expect(attempts).toEqual([]);
  });

  it("refuses malformed input without touching the attempt log", async () => {
    const { store } = fakeStore();
    for (const input of [null, {}, { email: "not-an-email", password: "x" }, "ada@example.com"]) {
      expect(await attemptSignIn(input, store, { now: T0 })).toEqual({
        ok: false,
        error: "INVALID_CREDENTIALS",
      });
    }
    expect(store.recordAttempt).not.toHaveBeenCalled();
  });

  it("normalizes the email, so case and spaces don't get a fresh allowance", async () => {
    const { store } = fakeStore();
    await failTimes(store, 5, T0, { email: " ADA@example.com ", password: "nope nope" });
    expect(await attemptSignIn(right, store, { now: T0 })).toMatchObject({ error: "RATE_LIMITED" });
  });
});
