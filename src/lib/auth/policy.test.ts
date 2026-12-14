import { describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import {
  canEditReferrerProfile,
  canUseAssistant,
  canReadFeedback,
  canReadPrivateNote,
  canReviewRequest,
  canSubmitRequest,
  canViewRequest,
  canWithdrawRequest,
  canWriteFeedback,
  canWritePrivateNote,
  type SessionUser,
} from "./policy";

const { PENDING, APPROVED, DECLINED, REFERRED, INTERVIEWING, OFFER, CLOSED } = RequestStatus;

// Fixtures: one request from candidate-1 to referrer-1. The "other" users are unrelated to it.
const candidate: SessionUser = { id: "candidate-1", role: Role.CANDIDATE };
const referrer: SessionUser = { id: "referrer-1", role: Role.REFERRER };
const otherCandidate: SessionUser = { id: "candidate-2", role: Role.CANDIDATE };
const otherReferrer: SessionUser = { id: "referrer-2", role: Role.REFERRER };

const request = { candidateId: candidate.id, referrerId: referrer.id };

/** The same request, currently in `status`, whose StatusChange rows moved it to each of `history`. */
function requestIn(status: RequestStatus, history: readonly RequestStatus[] = []) {
  return { ...request, status, statusChanges: history.map((to) => ({ to })) };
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
  // Decided by the status alone, so these requests have no history. CLOSED depends on the
  // history: see #17 below.
  it.each([REFERRED, INTERVIEWING, OFFER])(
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

// #17: a request also reaches CLOSED without being referred (withdrawn while pending, or closed
// after approval), so for a CLOSED request the StatusChange history decides.
const REFERRED_THEN_CLOSED = [PENDING, APPROVED, REFERRED, CLOSED];

describe("#17 AC1: feedback on a CLOSED request needs a move to REFERRED in its history", () => {
  it.each([
    ["referred, then closed", REFERRED_THEN_CLOSED],
    ["interviewed, then closed", [PENDING, APPROVED, REFERRED, INTERVIEWING, CLOSED]],
  ])("the assigned referrer may write feedback on a request %s", (_label, history) => {
    expect(canWriteFeedback(referrer, requestIn(CLOSED, history))).toEqual(ALLOWED);
  });

  it.each([
    ["the owning candidate", candidate],
    ["another candidate", otherCandidate],
    ["another referrer", otherReferrer],
  ])("%s is still FORBIDDEN on it", (_label, user) => {
    expect(canWriteFeedback(user, requestIn(CLOSED, REFERRED_THEN_CLOSED))).toEqual(FORBIDDEN);
  });
});

describe("#17 AC2: a request closed from PENDING or APPROVED is NOT_REFERRED_YET", () => {
  it.each([
    ["withdrawn while pending", [PENDING, CLOSED]],
    ["closed after approval", [PENDING, APPROVED, CLOSED]],
    // No StatusChange row at all can't show a referral, so it fails closed.
    ["with no history", []],
  ])("on a request %s", (_label, history) => {
    expect(canWriteFeedback(referrer, requestIn(CLOSED, history))).toEqual(NOT_REFERRED_YET);
  });
});

describe("#17 AC3: the other statuses behave as before (#9 AC4), whatever their history", () => {
  it.each([
    [REFERRED, [PENDING, APPROVED, REFERRED], ALLOWED],
    [INTERVIEWING, [PENDING, APPROVED, REFERRED, INTERVIEWING], ALLOWED],
    [OFFER, [PENDING, APPROVED, REFERRED, INTERVIEWING, OFFER], ALLOWED],
    [PENDING, [PENDING], NOT_REFERRED_YET],
    [APPROVED, [PENDING, APPROVED], NOT_REFERRED_YET],
    [DECLINED, [PENDING, DECLINED], NOT_REFERRED_YET],
  ])("%s after %j → %o", (status, history, expected) => {
    expect(canWriteFeedback(referrer, requestIn(status, history))).toEqual(expected);
  });
});

describe("AC5: private notes are readable by their author and writable by the assigned referrer", () => {
  // A note referrer-1 wrote on candidate-1's request.
  const note = { authorId: referrer.id };

  describe("canReadPrivateNote", () => {
    it("the author may read it", () => {
      expect(canReadPrivateNote(referrer, note)).toEqual(ALLOWED);
    });

    it.each([
      ["the owning candidate", candidate],
      ["another candidate", otherCandidate],
      ["another referrer", otherReferrer],
      ["a CANDIDATE with the author's id", { id: referrer.id, role: Role.CANDIDATE }],
    ])("%s is FORBIDDEN", (_label, user) => {
      expect(canReadPrivateNote(user, note)).toEqual(FORBIDDEN);
    });
  });

  describe("canWritePrivateNote", () => {
    it.each(Object.values(RequestStatus))(
      "the assigned referrer may write one on a %s request",
      (status) => {
        expect(canWritePrivateNote(referrer, requestIn(status))).toEqual(ALLOWED);
      },
    );

    it.each([
      ["the owning candidate", candidate],
      ["another candidate", otherCandidate],
      ["another referrer", otherReferrer],
      ["a CANDIDATE with the referrer's id", { id: referrer.id, role: Role.CANDIDATE }],
    ])("%s is FORBIDDEN", (_label, user) => {
      expect(canWritePrivateNote(user, request)).toEqual(FORBIDDEN);
    });
  });
});

describe("AC6: canEditReferrerProfile allows only the referrer the profile belongs to", () => {
  // referrer-1's profile.
  const profile = { userId: referrer.id };

  it("its referrer may edit it", () => {
    expect(canEditReferrerProfile(referrer, profile)).toEqual(ALLOWED);
  });

  it.each([
    ["another referrer", otherReferrer],
    ["a candidate", candidate],
    ["a CANDIDATE with the referrer's id", { id: referrer.id, role: Role.CANDIDATE }],
  ])("%s is FORBIDDEN", (_label, user) => {
    expect(canEditReferrerProfile(user, profile)).toEqual(FORBIDDEN);
  });
});

describe("AC7: canSubmitRequest allows only candidates", () => {
  it.each([candidate, otherCandidate])("candidate $id may submit", (user) => {
    expect(canSubmitRequest(user)).toEqual(ALLOWED);
  });

  it.each([referrer, otherReferrer])("referrer $id is FORBIDDEN", (user) => {
    expect(canSubmitRequest(user)).toEqual(FORBIDDEN);
  });
});

describe("#28 AC5: canWithdrawRequest allows only the owning candidate", () => {
  it("the owning candidate may withdraw", () => {
    expect(canWithdrawRequest(candidate, request)).toEqual(ALLOWED);
  });

  it.each([
    // The status machine lets the assigned referrer close an approved request, but that is
    // not a withdrawal and must not be recorded as one.
    ["the assigned referrer", referrer],
    ["another candidate", otherCandidate],
    ["another referrer", otherReferrer],
    ["a referrer whose id is the owner's", { id: candidate.id, role: Role.REFERRER }],
  ])("%s is FORBIDDEN", (_label, user) => {
    expect(canWithdrawRequest(user, request)).toEqual(FORBIDDEN);
  });
});

describe("#50 AC7: canUseAssistant allows only candidates", () => {
  it.each([candidate, otherCandidate])("candidate $id may run the assistant", (user) => {
    expect(canUseAssistant(user)).toEqual(ALLOWED);
  });

  it.each([referrer, otherReferrer])("referrer $id is FORBIDDEN", (user) => {
    expect(canUseAssistant(user)).toEqual(FORBIDDEN);
  });
});

describe("#34 AC4: canReviewRequest allows only the referrer the request is addressed to", () => {
  it("the assigned referrer may review it in their queue", () => {
    expect(canReviewRequest(referrer, request)).toEqual(ALLOWED);
  });

  it.each([
    // The owner may view the request, but on their own page; the referrer's page shows the
    // candidate's email and, later, the referrer's private notes.
    ["the owning candidate", candidate],
    ["another candidate", otherCandidate],
    ["another referrer", otherReferrer],
    ["a candidate whose id is the referrer's", { id: referrer.id, role: Role.CANDIDATE }],
  ])("%s is FORBIDDEN", (_label, user) => {
    expect(canReviewRequest(user, request)).toEqual(FORBIDDEN);
  });
});
