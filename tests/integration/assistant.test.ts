import { afterAll, describe, expect, it, vi } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/policy";
import { analyzeForCandidate, type AgentRunner } from "@/server/assistant";

/**
 * Issue #50 against a real Postgres, with a fake agent: the role check, the availability switch
 * and the per-candidate rate limit must hold before any model is called, and parallel runs must
 * count each other.
 */

const run = `it-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const createdUserIds: string[] = [];

async function createUser(label: string, role: Role): Promise<SessionUser> {
  const user = await db.user.create({
    data: { email: `${run}-${label}@example.com`, name: `${label} (${run})`, role },
    select: { id: true, role: true },
  });
  createdUserIds.push(user.id);
  return user;
}

const INPUT = {
  jobDescription:
    "Build and operate the payment APIs that millions of businesses rely on every day.",
  background: "New grad, two internships building TypeScript APIs and a Stripe side project.",
};
const ANALYSIS = {
  matchScore: 72,
  strengths: ["Two TypeScript API internships"],
  gaps: ["No Go experience"],
  blurb: "A new grad who built payment flows in two internships.",
  prepChecklist: [
    "Review idempotency keys",
    "Practice an API design question",
    "Prepare an incident story",
  ],
};

const answering = (output: unknown) => vi.fn<AgentRunner>(async () => ({ ok: true, output }));
const runsOf = (user: SessionUser) => db.assistantRun.count({ where: { userId: user.id } });

afterAll(async () => {
  // Assistant runs cascade with their users.
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("AC7: only a candidate can run the assistant", () => {
  it("refuses a referrer before calling the agent or logging a run", async () => {
    const referrer = await createUser("referrer", Role.REFERRER);
    const runAgent = answering(ANALYSIS);

    const result = await analyzeForCandidate(referrer, INPUT, { mode: "api_key", runAgent });

    expect(result).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(runAgent).not.toHaveBeenCalled();
    expect(await runsOf(referrer)).toBe(0);
  });
});

describe("AC3: when the assistant is off, nothing runs", () => {
  it("returns OFF without calling the agent or logging a run", async () => {
    const candidate = await createUser("cand-off", Role.CANDIDATE);
    const runAgent = answering(ANALYSIS);

    const result = await analyzeForCandidate(candidate, INPUT, { mode: "off", runAgent });

    expect(result).toEqual({ ok: false, error: "OFF" });
    expect(runAgent).not.toHaveBeenCalled();
    expect(await runsOf(candidate)).toBe(0);
  });
});

describe("AC1: invalid input is refused before any run", () => {
  it("returns the field errors without calling the agent or logging a run", async () => {
    const candidate = await createUser("cand-input", Role.CANDIDATE);
    const runAgent = answering(ANALYSIS);

    const result = await analyzeForCandidate(
      candidate,
      { jobDescription: "too short", background: INPUT.background },
      { mode: "api_key", runAgent },
    );

    expect(result).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { jobDescription: "Paste the job description, at least 50 characters." },
    });
    expect(runAgent).not.toHaveBeenCalled();
    expect(await runsOf(candidate)).toBe(0);
  });
});

describe("AC5: the agent's output is validated before it is returned", () => {
  it("calls the agent with the built prompt and the mode, and returns the analysis", async () => {
    const candidate = await createUser("cand-ok", Role.CANDIDATE);
    const runAgent = answering(ANALYSIS);

    const result = await analyzeForCandidate(candidate, INPUT, { mode: "local_login", runAgent });

    expect(result).toEqual({ ok: true, value: ANALYSIS });
    expect(runAgent).toHaveBeenCalledTimes(1);
    const [prompt, mode] = runAgent.mock.calls[0];
    expect(mode).toBe("local_login");
    expect(prompt.user).toContain(INPUT.jobDescription);
    expect(prompt.user).toContain(INPUT.background);
    expect(prompt.system).not.toContain(INPUT.background);
    expect(await runsOf(candidate)).toBe(1);
  });

  it("accepts the analysis as JSON text too", async () => {
    const candidate = await createUser("cand-text", Role.CANDIDATE);

    const result = await analyzeForCandidate(candidate, INPUT, {
      mode: "api_key",
      runAgent: answering(JSON.stringify(ANALYSIS)),
    });

    expect(result).toEqual({ ok: true, value: ANALYSIS });
  });

  it("returns INVALID_OUTPUT, without the model's text, for the wrong shape", async () => {
    const candidate = await createUser("cand-bad", Role.CANDIDATE);
    const leaked = { ...ANALYSIS, matchScore: 140, blurb: "CANARY-assistant-output" };

    const result = await analyzeForCandidate(candidate, INPUT, {
      mode: "api_key",
      runAgent: answering(leaked),
    });

    expect(result).toEqual({ ok: false, error: "INVALID_OUTPUT" });
    expect(JSON.stringify(result)).not.toContain("CANARY");
  });

  it("returns AGENT_FAILED when the agent fails, and the run still counts", async () => {
    const candidate = await createUser("cand-fail", Role.CANDIDATE);
    const runAgent = vi.fn<AgentRunner>(async () => ({ ok: false, error: "AGENT_FAILED" }));

    const result = await analyzeForCandidate(candidate, INPUT, { mode: "api_key", runAgent });

    expect(result).toEqual({ ok: false, error: "AGENT_FAILED" });
    expect(await runsOf(candidate)).toBe(1);
  });
});

describe("AC4: at most 5 runs per candidate per hour", () => {
  it("refuses the sixth run with the time the oldest run expires, and doesn't log it", async () => {
    const candidate = await createUser("cand-rate", Role.CANDIDATE);
    const runAgent = answering(ANALYSIS);
    const start = new Date();
    const at = (minutes: number) => () => new Date(start.getTime() + minutes * 60_000);

    for (let minute = 0; minute < 5; minute++) {
      const result = await analyzeForCandidate(candidate, INPUT, {
        mode: "api_key",
        runAgent,
        now: at(minute),
      });
      expect(result.ok).toBe(true);
    }
    const sixth = await analyzeForCandidate(candidate, INPUT, {
      mode: "api_key",
      runAgent,
      now: at(10),
    });

    expect(sixth).toEqual({
      ok: false,
      error: "RATE_LIMITED",
      retryAt: new Date(start.getTime() + 60 * 60_000),
    });
    expect(runAgent).toHaveBeenCalledTimes(5);
    expect(await runsOf(candidate)).toBe(5);
  });

  it("lets only 5 of 8 parallel runs through", async () => {
    const candidate = await createUser("cand-race", Role.CANDIDATE);
    const runAgent = answering(ANALYSIS);

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        analyzeForCandidate(candidate, INPUT, { mode: "api_key", runAgent }),
      ),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(5);
    expect(results.filter((result) => !result.ok && result.error === "RATE_LIMITED")).toHaveLength(
      3,
    );
    expect(runAgent).toHaveBeenCalledTimes(5);
    expect(await runsOf(candidate)).toBe(5);
  });

  it("counts each candidate separately", async () => {
    const busy = await createUser("cand-busy", Role.CANDIDATE);
    const fresh = await createUser("cand-fresh", Role.CANDIDATE);
    const runAgent = answering(ANALYSIS);
    for (let i = 0; i < 5; i++)
      await analyzeForCandidate(busy, INPUT, { mode: "api_key", runAgent });

    const result = await analyzeForCandidate(fresh, INPUT, { mode: "api_key", runAgent });

    expect(result.ok).toBe(true);
  });
});
