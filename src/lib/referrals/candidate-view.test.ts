import { describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import { toCandidateView, type CandidateRequestRow } from "./candidate-view";

const { PENDING, APPROVED, DECLINED, REFERRED, CLOSED } = RequestStatus;

const owner = { id: "cand-1", role: Role.CANDIDATE };

const at = (iso: string) => new Date(iso);

const row = (overrides: Partial<CandidateRequestRow> = {}): CandidateRequestRow => ({
  id: "req-1",
  candidateId: "cand-1",
  referrerId: "ref-1",
  company: "Stripe",
  roleTitle: "Software Engineer",
  jobDescription: "<b>Build</b> payment APIs.",
  jobUrl: "https://stripe.com/jobs/123",
  resumeUrl: "https://example.com/resume.pdf",
  candidateNote: null,
  status: PENDING,
  declineReason: null,
  createdAt: at("2026-12-01T10:00:00Z"),
  updatedAt: at("2026-12-01T10:00:00Z"),
  referrer: { name: "Riley Referrer" },
  statusChanges: [
    {
      id: "sc-1",
      from: null,
      to: PENDING,
      actorId: "cand-1",
      reason: null,
      createdAt: at("2026-12-01T10:00:00Z"),
    },
  ],
  feedback: [],
  ...overrides,
});

describe("AC4: the candidate view of a request", () => {
  it("keeps only the listed fields, so private notes can never ride along", () => {
    const leaky = Object.assign(row(), {
      privateNotes: [{ id: "pn-1", body: "SECRET: weak resume" }],
    });
    const view = toCandidateView(leaky, owner);
    expect(Object.keys(view).sort()).toEqual(
      [
        "canWithdraw",
        "company",
        "createdAt",
        "declineReason",
        "feedback",
        "id",
        "candidateNote",
        "jobDescription",
        "jobUrl",
        "referrerName",
        "resumeUrl",
        "roleTitle",
        "status",
        "timeline",
        "updatedAt",
      ].sort(),
    );
    expect(JSON.stringify(view)).not.toContain("SECRET");
  });

  it("passes user text through unchanged for the page to render as text", () => {
    expect(toCandidateView(row(), owner).jobDescription).toBe("<b>Build</b> payment APIs.");
  });

  it("orders the timeline oldest first and marks the candidate's own changes", () => {
    const view = toCandidateView(
      row({
        status: REFERRED,
        statusChanges: [
          {
            id: "sc-3",
            from: APPROVED,
            to: REFERRED,
            actorId: "ref-1",
            reason: null,
            createdAt: at("2026-12-03T09:00:00Z"),
          },
          {
            id: "sc-1",
            from: null,
            to: PENDING,
            actorId: "cand-1",
            reason: null,
            createdAt: at("2026-12-01T10:00:00Z"),
          },
          {
            id: "sc-2",
            from: PENDING,
            to: APPROVED,
            actorId: "ref-1",
            reason: null,
            createdAt: at("2026-12-02T09:00:00Z"),
          },
        ],
      }),
      owner,
    );
    expect(view.timeline.map((entry) => [entry.id, entry.byYou])).toEqual([
      ["sc-1", true],
      ["sc-2", false],
      ["sc-3", false],
    ]);
    expect(view.timeline[0]).toMatchObject({
      from: null,
      to: PENDING,
      at: at("2026-12-01T10:00:00Z"),
    });
  });

  it("orders interview feedback by round, then by when it was written", () => {
    const view = toCandidateView(
      row({
        status: REFERRED,
        feedback: [
          {
            id: "fb-2",
            round: 2,
            title: "Onsite",
            body: "Strong system design.",
            createdAt: at("2026-12-05T00:00:00Z"),
          },
          {
            id: "fb-1b",
            round: 1,
            title: "Phone screen, follow-up",
            body: "…",
            createdAt: at("2026-12-04T12:00:00Z"),
          },
          {
            id: "fb-1a",
            round: 1,
            title: "Phone screen",
            body: "Good fundamentals.",
            createdAt: at("2026-12-04T00:00:00Z"),
          },
        ],
      }),
      owner,
    );
    expect(view.feedback.map((item) => item.id)).toEqual(["fb-1a", "fb-1b", "fb-2"]);
  });

  it("shows the decline reason only when the request is declined", () => {
    expect(
      toCandidateView(row({ status: DECLINED, declineReason: "Role filled" }), owner).declineReason,
    ).toBe("Role filled");
    expect(
      toCandidateView(row({ status: PENDING, declineReason: "stale" }), owner).declineReason,
    ).toBeNull();
  });
});

describe("AC5: withdrawal is offered to the owner while the status machine allows it", () => {
  it.each([
    [PENDING, true],
    [APPROVED, true],
    [REFERRED, false],
    [DECLINED, false],
    [CLOSED, false],
  ])("lets the owner withdraw a %s request: %s", (status, expected) => {
    expect(toCandidateView(row({ status }), owner).canWithdraw).toBe(expected);
  });

  it("never offers withdrawal to anyone but the owner", () => {
    const otherCandidate = { id: "cand-2", role: Role.CANDIDATE };
    expect(toCandidateView(row(), otherCandidate).canWithdraw).toBe(false);
  });

  it("doesn't call it withdrawing when the assigned referrer could close an approved request", () => {
    const assignedReferrer = { id: "ref-1", role: Role.REFERRER };
    expect(toCandidateView(row({ status: APPROVED }), assignedReferrer).canWithdraw).toBe(false);
  });
});
