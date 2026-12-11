import { describe, expect, it } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { BCRYPT_COST, parseSignUp } from "./sign-up-input";

const valid = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  password: "correct horse",
  role: Role.CANDIDATE,
};

describe("AC1: validates sign-up input", () => {
  it("accepts a valid candidate and a valid referrer", () => {
    expect(parseSignUp(valid)).toEqual({ ok: true, value: valid });
    expect(parseSignUp({ ...valid, role: Role.REFERRER })).toEqual({
      ok: true,
      value: { ...valid, role: Role.REFERRER },
    });
  });

  it("trims and lowercases the email and trims the name", () => {
    const result = parseSignUp({ ...valid, email: "  Ada@Example.COM ", name: "  Ada  " });
    expect(result).toEqual({
      ok: true,
      value: { ...valid, email: "ada@example.com", name: "Ada" },
    });
  });

  it("keeps the password exactly as typed, spaces included", () => {
    const result = parseSignUp({ ...valid, password: "  spaced out  " });
    expect(result.ok && result.value.password).toBe("  spaced out  ");
  });

  it.each(["not-an-email", "ada@", "@example.com", ""])("rejects the email %j", (email) => {
    const result = parseSignUp({ ...valid, email });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.fieldErrors.email).toBeTruthy();
  });

  it("rejects a password shorter than 8 characters", () => {
    const result = parseSignUp({ ...valid, password: "1234567" });
    expect(!result.ok && result.error.fieldErrors.password).toMatch(/at least 8/);
  });

  it("accepts exactly 8 characters and exactly 72 bytes", () => {
    expect(parseSignUp({ ...valid, password: "12345678" }).ok).toBe(true);
    expect(parseSignUp({ ...valid, password: "a".repeat(72) }).ok).toBe(true);
  });

  it("rejects a password over 72 bytes, counting UTF-8 bytes, not characters", () => {
    expect(parseSignUp({ ...valid, password: "a".repeat(73) }).ok).toBe(false);
    // 37 × "é" is 37 characters but 74 bytes: bcrypt would silently ignore the tail.
    const result = parseSignUp({ ...valid, password: "é".repeat(37) });
    expect(!result.ok && result.error.fieldErrors.password).toMatch(/72/);
  });

  it("rejects an empty or blank name and a name over 80 characters", () => {
    expect(parseSignUp({ ...valid, name: "   " }).ok).toBe(false);
    expect(parseSignUp({ ...valid, name: "x".repeat(81) }).ok).toBe(false);
    expect(parseSignUp({ ...valid, name: "x".repeat(80) }).ok).toBe(true);
  });

  it("accepts only the two Prisma roles", () => {
    for (const role of ["ADMIN", "candidate", "", undefined]) {
      const result = parseSignUp({ ...valid, role });
      expect(!result.ok && result.error.fieldErrors.role).toBeTruthy();
    }
  });

  it("reports every invalid field at once, one message per field", () => {
    const result = parseSignUp({ name: "", email: "nope", password: "short", role: "ADMIN" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.error.fieldErrors).sort()).toEqual([
      "email",
      "name",
      "password",
      "role",
    ]);
    for (const message of Object.values(result.error.fieldErrors)) {
      expect(typeof message).toBe("string");
    }
  });

  it.each([
    ["a missing name", { name: undefined }, "name", "Enter your name."],
    ["a blank name", { name: "   " }, "name", "Enter your name."],
    ["a name over 80 characters", { name: "x".repeat(81) }, "name", "Use at most 80 characters."],
    ["a missing email", { email: undefined }, "email", "Enter a valid email."],
    ["an invalid email", { email: "ada@" }, "email", "Enter a valid email."],
    ["a missing password", { password: undefined }, "password", "Enter a password."],
    ["a short password", { password: "1234567" }, "password", "Use at least 8 characters."],
    [
      "a password over 72 bytes",
      { password: "é".repeat(37) },
      "password",
      "Use at most 72 bytes (fewer if you use accented letters or emoji).",
    ],
    ["an unknown role", { role: "ADMIN" }, "role", "Choose candidate or referrer."],
  ])("shows the form's message for %s", (_label, override, field, message) => {
    expect(parseSignUp({ ...valid, ...override })).toEqual({
      ok: false,
      error: { fieldErrors: { [field]: message } },
    });
  });

  it.each([null, "ada@example.com"])("asks for every field when the input is %j", (input) => {
    expect(parseSignUp(input)).toEqual({
      ok: false,
      error: {
        fieldErrors: {
          name: "Required.",
          email: "Required.",
          password: "Required.",
          role: "Required.",
        },
      },
    });
  });
});

describe("Security: passwords are stored as bcrypt hashes", () => {
  it("uses work factor 12 for sign-up and the demo seed", () => {
    expect(BCRYPT_COST).toBe(12);
  });
});
