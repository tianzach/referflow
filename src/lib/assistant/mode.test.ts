import { describe, expect, it } from "vitest";
import { assistantAuthor, assistantMode } from "./mode";

describe("AC3: assistantMode decides from the environment whether the assistant runs", () => {
  it("uses the API key when one is set, in any environment", () => {
    expect(assistantMode({ ANTHROPIC_API_KEY: "sk-test", NODE_ENV: "production" })).toBe("api_key");
    expect(assistantMode({ ANTHROPIC_API_KEY: "sk-test", NODE_ENV: "development" })).toBe(
      "api_key",
    );
  });

  it("prefers the API key over the local sign-in", () => {
    expect(
      assistantMode({
        ANTHROPIC_API_KEY: "sk-test",
        ASSISTANT_LOCAL_LOGIN: "1",
        NODE_ENV: "development",
      }),
    ).toBe("api_key");
  });

  it("uses the developer's own sign-in when ASSISTANT_LOCAL_LOGIN=1 outside production", () => {
    expect(assistantMode({ ASSISTANT_LOCAL_LOGIN: "1", NODE_ENV: "development" })).toBe(
      "local_login",
    );
    expect(assistantMode({ ASSISTANT_LOCAL_LOGIN: "1", NODE_ENV: "test" })).toBe("local_login");
    expect(assistantMode({ ASSISTANT_LOCAL_LOGIN: "1" })).toBe("local_login");
  });

  it("never uses the local sign-in in production", () => {
    expect(assistantMode({ ASSISTANT_LOCAL_LOGIN: "1", NODE_ENV: "production" })).toBe("off");
  });

  it.each([
    ["nothing set", {}],
    ["an empty key", { ANTHROPIC_API_KEY: "" }],
    ["a key of only spaces", { ANTHROPIC_API_KEY: "   " }],
    ["the switch set to true instead of 1", { ASSISTANT_LOCAL_LOGIN: "true" }],
    ["the switch set to 0", { ASSISTANT_LOCAL_LOGIN: "0" }],
  ])("is off with %s", (_label, env) => {
    expect(assistantMode(env)).toBe("off");
  });
});

describe("#68 AC1: assistantMode uses Gemini when only a Gemini key is set", () => {
  it("uses Gemini with GEMINI_API_KEY, in any environment", () => {
    expect(assistantMode({ GEMINI_API_KEY: "g-test", NODE_ENV: "production" })).toBe("gemini");
    expect(assistantMode({ GEMINI_API_KEY: "g-test", NODE_ENV: "development" })).toBe("gemini");
    expect(assistantMode({ GEMINI_API_KEY: "g-test" })).toBe("gemini");
  });

  it("prefers the Anthropic key over the Gemini key", () => {
    expect(
      assistantMode({
        ANTHROPIC_API_KEY: "sk-test",
        GEMINI_API_KEY: "g-test",
        NODE_ENV: "production",
      }),
    ).toBe("api_key");
  });

  it("prefers the developer's own sign-in over the Gemini key outside production", () => {
    expect(
      assistantMode({
        ASSISTANT_LOCAL_LOGIN: "1",
        GEMINI_API_KEY: "g-test",
        NODE_ENV: "development",
      }),
    ).toBe("local_login");
  });

  it("uses Gemini in production even when the local switch is set", () => {
    expect(
      assistantMode({
        ASSISTANT_LOCAL_LOGIN: "1",
        GEMINI_API_KEY: "g-test",
        NODE_ENV: "production",
      }),
    ).toBe("gemini");
  });

  it.each([
    ["an empty Gemini key", { GEMINI_API_KEY: "" }],
    ["a Gemini key of only spaces", { GEMINI_API_KEY: "   " }],
  ])("is off with %s", (_label, env) => {
    expect(assistantMode(env)).toBe("off");
  });
});

describe("#68 AC4: assistantAuthor names the model under an analysis", () => {
  it.each([
    ["api_key", "Claude"],
    ["local_login", "Claude"],
    ["gemini", "Gemini"],
  ] as const)("names %s as %s", (mode, author) => {
    expect(assistantAuthor(mode)).toBe(author);
  });

  it("has no author when the assistant is off", () => {
    expect(assistantAuthor("off")).toBeNull();
  });
});
