import { describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import { canReadFeedback, canViewRequest, canWriteFeedback, type SessionUser } from "./policy";

const { PENDING, APPROVED, DECLINED, REFERRED, INTERVIEWING, OFFER, CLOSED } = RequestStatus;

// Fixtures: one request from candidate-1 to referrer-1. The "other" users are unrelated to it.
const candidate: SessionUser = { id: "candidate-1", role: Role.CANDIDATE };
const referrer: SessionUser = { id: "referrer-1", role: Role.REFERRER };
const otherCandidate: SessionUser = { id: "candidate-2", role: Role.CANDIDATE };
const otherReferrer: SessionUser = { id: "referrer-2", role: Role.REFERRER };

const request = { candidateId: candidate.id, referrerId: referrer.id };

/** The same request, currently in `status`. */
function requestIn(status: RequestStatus) {
  return { ...request, status };
}

const ALLOWED = { ok: true };
const FORBIDDEN = { ok: false, error: "FORBIDDEN" };
const NOT_REFERRED_YET = { ok: false, error: "NOT_REFERRED_YET" };

describe("AC1: canViewRequest allows only the owning candidate and the assigned referrer", () => {
  it.each([
    ["the owning candidate", candidate],
    ["the assigned referrer", referrer],
  ])("%s may view it", (_label, user) => {
    expect(canViewRequest(user, request)).toEqual(ALLOWED);
  });

  it.each([
    ["another candidate", otherCandidate],
    ["another referrer", otherReferrer],
  ])("%s is FORBIDDEN", (_label, user) => {
    expect(canViewRequest(user, request)).toEqual(FORBIDDEN);
  });
});

describe("AC2: role and id must both match", () => {
  it("a REFERRER whose id equals candidateId is FORBIDDEN", () => {
    const user = { id: candidate.id, role: Role.REFERRER };
    expect(canViewRequest(user, request)).toEqual(FORBIDDEN);
  });

  it("a CANDIDATE whose id equals referrerId is FORBIDDEN", () => {
    const user = { id: referrer.id, role: Role.CANDIDATE };
    expect(canViewRequest(user, request)).toEqual(FORBIDDEN);
  });
});

describe("AC3: canReadFeedback follows the canViewRequest rule", () => {
  it.each([
    ["the owning candidate", candidate, ALLOWED],
    ["the assigned referrer", referrer, ALLOWED],
    ["another candidate", otherCandidate, FORBIDDEN],
    ["another referrer", otherReferrer, FORBIDDEN],
    ["a REFERRER with the candidate's id", { id: candidate.id, role: Role.REFERRER }, FORBIDDEN],
    ["a CANDIDATE with the referrer's id", { id: referrer.id, role: Role.CANDIDATE }, FORBIDDEN],
  ])("%s → %o", (_label, user, expected) => {
    expect(canReadFeedback(user, request)).toEqual(expected);
    expect(canReadFeedback(user, request)).toEqual(canViewRequest(user, request));
  });
});

describe("AC4: canWriteFeedback allows only the assigned referrer, once the request is referred", () => {
  it.each([REFERRED, INTERVIEWING, OFFER, CLOSED])(
    "the assigned referrer may write feedback on a %s request",
    (status) => {
      expect(canWriteFeedback(referrer, requestIn(status))).toEqual(ALLOWED);
    },
  );

  it.each([PENDING, APPROVED, DECLINED])(
    "the assigned referrer gets NOT_REFERRED_YET on a %s request",
    (status) => {
      expect(canWriteFeedback(referrer, requestIn(status))).toEqual(NOT_REFERRED_YET);
    },
  );

  // FORBIDDEN wins over NOT_REFERRED_YET, so a user with no access never learns the stage.
  describe.each([
    ["the owning candidate", candidate],
    ["another candidate", otherCandidate],
    ["another referrer", otherReferrer],
    ["a CANDIDATE with the referrer's id", { id: referrer.id, role: Role.CANDIDATE }],
  ])("%s", (_label, user) => {
    it.each(Object.values(RequestStatus))("is FORBIDDEN on a %s request", (status) => {
      expect(canWriteFeedback(user, requestIn(status))).toEqual(FORBIDDEN);
    });
  });
});
