import { describe, expect, it } from "vitest";
import { RequestStatus } from "@/generated/prisma/enums";
import { parseQueueTab, tabOf, toReferrerQueue, type QueueRequestRow } from "./referrer-queue";

const { PENDING, APPROVED, DECLINED, REFERRED, INTERVIEWING, OFFER, CLOSED } = RequestStatus;

const at = (iso: string) => new Date(iso);

function request(
  id: string,
  status: RequestStatus,
  createdAt: string,
  updatedAt = createdAt,
  candidateName: string | null = `Candidate ${id}`,
): QueueRequestRow {
  return {
    id,
    company: "Stripe",
    roleTitle: `Role ${id}`,
    status,
    createdAt: at(createdAt),
    updatedAt: at(updatedAt),
    candidate: { name: candidateName },
  };
}

const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);

describe("AC1: sorts the referrer's requests into pending, in progress and closed tabs", () => {
  it("puts every status in exactly one tab", () => {
    expect(Object.values(RequestStatus).map((status) => [status, tabOf(status)])).toEqual([
      [PENDING, "pending"],
      [APPROVED, "active"],
      [DECLINED, "closed"],
      [REFERRED, "active"],
      [INTERVIEWING, "active"],
      [OFFER, "closed"],
      [CLOSED, "closed"],
    ]);
  });

  it("counts every tab, whichever tab is open", () => {
    const requests = [
      request("p1", PENDING, "2026-12-01T00:00:00Z"),
      request("p2", PENDING, "2026-12-02T00:00:00Z"),
      request("a1", REFERRED, "2026-12-03T00:00:00Z"),
      request("c1", CLOSED, "2026-12-04T00:00:00Z"),
    ];

    expect(toReferrerQueue(requests, "closed").counts).toEqual({
      pending: 2,
      active: 1,
      closed: 1,
    });
    expect(toReferrerQueue([], "pending").counts).toEqual({ pending: 0, active: 0, closed: 0 });
  });

  it("lists pending requests oldest first, because they have waited longest", () => {
    const requests = [
      request("new", PENDING, "2026-12-09T10:00:00Z"),
      request("old", PENDING, "2026-12-01T10:00:00Z"),
      request("mid", PENDING, "2026-12-05T10:00:00Z", "2026-12-09T23:00:00Z"),
    ];

    expect(ids(toReferrerQueue(requests, "pending").rows)).toEqual(["old", "mid", "new"]);
  });

  it("lists in-progress and closed requests most recently changed first", () => {
    const requests = [
      request("approved", APPROVED, "2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z"),
      request("interviewing", INTERVIEWING, "2026-11-20T00:00:00Z", "2026-12-08T00:00:00Z"),
      request("referred", REFERRED, "2026-12-03T00:00:00Z", "2026-12-04T00:00:00Z"),
      request("declined", DECLINED, "2026-12-01T00:00:00Z", "2026-12-01T05:00:00Z"),
      request("offer", OFFER, "2026-11-01T00:00:00Z", "2026-12-09T00:00:00Z"),
      request("closed", CLOSED, "2026-12-05T00:00:00Z", "2026-12-06T00:00:00Z"),
    ];

    expect(ids(toReferrerQueue(requests, "active").rows)).toEqual([
      "interviewing",
      "referred",
      "approved",
    ]);
    expect(ids(toReferrerQueue(requests, "closed").rows)).toEqual(["offer", "closed", "declined"]);
  });

  it("shows company, role, candidate, status, when it was sent and when it last changed", () => {
    const requests = [
      request("x", APPROVED, "2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z", "Ada Lovelace"),
    ];

    expect(toReferrerQueue(requests, "active")).toEqual({
      tab: "active",
      counts: { pending: 0, active: 1, closed: 0 },
      rows: [
        {
          id: "x",
          company: "Stripe",
          roleTitle: "Role x",
          candidateName: "Ada Lovelace",
          status: APPROVED,
          submittedAt: at("2026-12-01T00:00:00Z"),
          lastChangeAt: at("2026-12-02T00:00:00Z"),
        },
      ],
    });
  });

  it('calls a candidate without a name "Unnamed candidate"', () => {
    const requests = [request("n", PENDING, "2026-12-01T00:00:00Z", undefined, null)];

    expect(toReferrerQueue(requests, "pending").rows[0]?.candidateName).toBe("Unnamed candidate");
  });

  it("shows only the open tab's requests", () => {
    const requests = [
      request("p", PENDING, "2026-12-01T00:00:00Z"),
      request("c", CLOSED, "2026-12-02T00:00:00Z"),
    ];

    expect(ids(toReferrerQueue(requests, "pending").rows)).toEqual(["p"]);
    expect(ids(toReferrerQueue(requests, "active").rows)).toEqual([]);
  });
});

describe("AC1: ?tab= picks the tab, and anything else falls back to pending", () => {
  it.each(["pending", "active", "closed"] as const)("accepts %s", (tab) => {
    expect(parseQueueTab(tab)).toBe(tab);
  });

  it.each<[string | string[] | undefined]>([
    [undefined],
    [""],
    ["PENDING"],
    ["all"],
    ["closed "],
    [["active"]],
  ])("falls back to pending for %j", (raw) => {
    expect(parseQueueTab(raw)).toBe("pending");
  });
});
