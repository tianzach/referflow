import { describe, expect, it, vi } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { DUMMY_PASSWORD_HASH, verifyCredentials, type CredentialStore } from "./credentials";

const ada = {
  id: "u1",
  name: "Ada",
  role: Role.CANDIDATE,
  passwordHash: "$2b$12$hash-of-correct-horse",
};

/** A store with one user whose password is "correct horse". */
function store(user: typeof ada | (Omit<typeof ada, "passwordHash"> & { passwordHash: null })) {
  const findUserByEmail = vi.fn(async (email: string) =>
    email === "ada@example.com" ? user : null,
  );
  const comparePassword = vi.fn(
    async (password: string, hash: string) =>
      hash === ada.passwordHash && password === "correct horse",
  );
  return { findUserByEmail, comparePassword } satisfies CredentialStore;
}

describe("AC2: checks credentials without revealing which accounts exist", () => {
  it("returns the user's id, role and name for the right email and password", async () => {
    const deps = store(ada);
    const result = await verifyCredentials(
      { email: "ada@example.com", password: "correct horse" },
      deps,
    );
    expect(result).toEqual({ ok: true, value: { id: "u1", name: "Ada", role: Role.CANDIDATE } });
  });

  it("never returns the password hash", async () => {
    const result = await verifyCredentials(
      { email: "ada@example.com", password: "correct horse" },
      store(ada),
    );
    expect(JSON.stringify(result)).not.toContain("hash");
  });

  it("normalizes the email before the lookup", async () => {
    const deps = store(ada);
    const result = await verifyCredentials(
      { email: "  Ada@Example.COM ", password: "correct horse" },
      deps,
    );
    expect(result.ok).toBe(true);
    expect(deps.findUserByEmail).toHaveBeenCalledWith("ada@example.com");
  });

  it("gives the same error for a wrong password and for an unknown email", async () => {
    const wrongPassword = await verifyCredentials(
      { email: "ada@example.com", password: "wrong horse" },
      store(ada),
    );
    const unknownEmail = await verifyCredentials(
      { email: "bob@example.com", password: "correct horse" },
      store(ada),
    );
    expect(wrongPassword).toEqual({ ok: false, error: "INVALID_CREDENTIALS" });
    expect(unknownEmail).toEqual(wrongPassword);
  });

  it("still runs one hash comparison for an unknown email, against a dummy hash", async () => {
    const deps = store(ada);
    await verifyCredentials({ email: "bob@example.com", password: "whatever" }, deps);
    expect(deps.comparePassword).toHaveBeenCalledTimes(1);
    expect(deps.comparePassword).toHaveBeenCalledWith("whatever", DUMMY_PASSWORD_HASH);
  });

  it("rejects an account without a password (e.g. OAuth-only) the same way", async () => {
    const deps = store({ ...ada, passwordHash: null });
    const result = await verifyCredentials(
      { email: "ada@example.com", password: "correct horse" },
      deps,
    );
    expect(result).toEqual({ ok: false, error: "INVALID_CREDENTIALS" });
    expect(deps.comparePassword).toHaveBeenCalledWith("correct horse", DUMMY_PASSWORD_HASH);
  });

  it.each([
    { email: "", password: "correct horse" },
    { email: "not-an-email", password: "correct horse" },
    { email: "ada@example.com", password: "" },
    { email: 42, password: "correct horse" },
    null,
  ])("rejects malformed input %j without a lookup", async (input) => {
    const deps = store(ada);
    expect(await verifyCredentials(input, deps)).toEqual({
      ok: false,
      error: "INVALID_CREDENTIALS",
    });
    expect(deps.findUserByEmail).not.toHaveBeenCalled();
  });

  it("rejects an account without a password even if the comparison matches", async () => {
    const deps = {
      ...store({ ...ada, passwordHash: null }),
      comparePassword: vi.fn(async () => true),
    };
    const result = await verifyCredentials(
      { email: "ada@example.com", password: "correct horse" },
      deps,
    );
    expect(result).toEqual({ ok: false, error: "INVALID_CREDENTIALS" });
  });

  it("uses a dummy hash that is a real bcrypt hash, so the comparison costs the same", () => {
    expect(DUMMY_PASSWORD_HASH).toMatch(/^\$2[aby]\$12\$[./A-Za-z0-9]{53}$/);
  });
});
