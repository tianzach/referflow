import { describe, expect, it } from "vitest";
import { RequestStatus } from "@/generated/prisma/enums";
import type { ExistingRequest, SubmitReferrer } from "./quota";
import type { NewReferralRequestInput } from "./request-input";
import { planNewRequest } from "./submit";

const CANDIDATE = "cand-1";

const referrer: SubmitReferrer = {
  userId: "ref-1",
  companies: ["Stripe", "Jane Street"],
  acceptingRequests: true,
};

const input: NewReferralRequestInput = {
  referrerId: "ref-1",
  company: "Stripe",
  roleTitle: "Software Engineer, New Grad",
  jobDescription: "Build payment APIs used by millions of businesses. ".repeat(2),
  jobUrl: "https://stripe.com/jobs/123",
  resumeUrl: "https://example.com/resume.pdf",
  candidateNote: "Met you at the career fair.",
};

const existingRequest = (overrides: Partial<ExistingRequest> = {}): ExistingRequest => ({
  candidateId: CANDIDATE,
  referrerId: "ref-1",
  company: "Stripe",
  roleTitle: "Software Engineer, New Grad",
  status: RequestStatus.PENDING,
  ...overrides,
});

describe("AC1: a valid submission becomes a PENDING request with its first status change", () => {
  it("plans the request row and a null → PENDING change made by the candidate", () => {
    const result = planNewRequest(CANDIDATE, input, referrer, []);
    expect(result).toEqual({
      ok: true,
      value: {
        request: {
          candidateId: CANDIDATE,
          referrerId: "ref-1",
          company: "Stripe",
          roleTitle: "Software Engineer, New Grad",
          jobDescription: input.jobDescription,
          jobUrl: "https://stripe.com/jobs/123",
          resumeUrl: "https://example.com/resume.pdf",
          candidateNote: "Met you at the career fair.",
          status: RequestStatus.PENDING,
        },
        firstChange: { from: null, to: RequestStatus.PENDING, actorId: CANDIDATE, reason: null },
      },
    });
  });

  it("stores the company with the referrer's spelling", () => {
    const result = planNewRequest(
      CANDIDATE,
      { ...input, company: "  jane   STREET " },
      referrer,
      [],
    );
    expect(result.ok && result.value.request.company).toBe("Jane Street");
  });

  it("stores a missing or blank note as null", () => {
    const { candidateNote: _omitted, ...withoutNote } = input;
    const none = planNewRequest(CANDIDATE, withoutNote, referrer, []);
    const blank = planNewRequest(CANDIDATE, { ...input, candidateNote: "" }, referrer, []);
    expect(none.ok && none.value.request.candidateNote).toBeNull();
    expect(blank.ok && blank.value.request.candidateNote).toBeNull();
  });

  it("allows a new request once the earlier one for the same role is terminal", () => {
    const closed = existingRequest({ status: RequestStatus.CLOSED });
    const declined = existingRequest({ status: RequestStatus.DECLINED });
    expect(planNewRequest(CANDIDATE, input, referrer, [closed, declined]).ok).toBe(true);
  });
});

describe("AC2: refused submissions", () => {
  it("refuses an unknown referrer", () => {
    expect(planNewRequest(CANDIDATE, input, null, [])).toEqual({
      ok: false,
      error: "REFERRER_NOT_FOUND",
    });
  });

  it("refuses a referrer who isn't accepting requests", () => {
    const paused = { ...referrer, acceptingRequests: false };
    expect(planNewRequest(CANDIDATE, input, paused, [])).toEqual({
      ok: false,
      error: "NOT_ACCEPTING",
    });
  });

  it("refuses a company the referrer doesn't offer", () => {
    expect(planNewRequest(CANDIDATE, { ...input, company: "Stripe Inc" }, referrer, [])).toEqual({
      ok: false,
      error: "COMPANY_NOT_OFFERED",
    });
  });

  it("refuses a second active request for the same referrer, company and role, ignoring case and spacing", () => {
    const active = existingRequest({
      roleTitle: "software engineer,  new grad",
      company: "STRIPE",
    });
    expect(planNewRequest(CANDIDATE, input, referrer, [active])).toEqual({
      ok: false,
      error: "DUPLICATE_ACTIVE_REQUEST",
    });
  });

  it("is a programmer error to pass a referrer other than the one the input names", () => {
    expect(() => planNewRequest(CANDIDATE, input, { ...referrer, userId: "ref-2" }, [])).toThrow(
      /referrer/i,
    );
  });
});
