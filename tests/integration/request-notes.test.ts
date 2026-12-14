import { afterAll, describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import type { SessionUser } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import { toCandidateView } from "@/lib/referrals/candidate-view";
import { findRequestForCandidatePage, listMyRequests } from "@/server/candidate-requests";
import { moveRequest } from "@/server/move-request";
import { getRequestForReferrer } from "@/server/referrer-requests";
import { addInterviewFeedback, addPrivateNote } from "@/server/request-notes";
import { submitRequest } from "@/server/submit-request";
import { withdrawRequest } from "@/server/withdraw-request";

/**
 * Issue #36 AC2–AC4 against a real Postgres (tracked in #37, AC5): private notes stay with their
 * author, and interview feedback reaches the candidate once the request has been referred. #17:
 * a CLOSED request takes feedback only if it was referred before it closed.
 */

const { APPROVED, REFERRED, CLOSED } = RequestStatus;

const run = `it-notes-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const createdUserIds: string[] = [];

async function createUser(label: string, role: Role, companies?: string[]): Promise<SessionUser> {
  const user = await db.user.create({
    data: {
      email: `${run}-${label}@example.com`,
      name: `${label} (${run})`,
      role,
      ...(companies && { referrerProfile: { create: { companies } } }),
    },
    select: { id: true, role: true },
  });
  createdUserIds.push(user.id);
  return user;
}

/** A referrer, another referrer, a candidate, and one pending request between the first two. */
async function setup(label: string) {
  const referrer = await createUser(`${label}-referrer`, Role.REFERRER, ["Stripe"]);
  const otherReferrer = await createUser(`${label}-other`, Role.REFERRER, ["Stripe"]);
  const candidate = await createUser(`${label}-candidate`, Role.CANDIDATE);
  const result = await submitRequest(candidate, {
    referrerId: referrer.id,
    company: "Stripe",
    roleTitle: "Engineer",
    jobDescription: "Build and operate payment APIs used by millions of businesses worldwide.",
    jobUrl: "https://stripe.com/jobs/123",
    resumeUrl: "https://example.com/resume.pdf",
  });
  if (!result.ok) throw new Error(`setup: ${result.error}`);
  return { referrer, otherReferrer, candidate, id: result.id };
}

async function refer(referrer: SessionUser, id: string) {
  for (const to of [APPROVED, REFERRED]) {
    const moved = await moveRequest(referrer, id, to);
    if (!moved.ok) throw new Error(`setup: ${moved.error}`);
  }
}

const feedback = { round: 1, title: "Phone screen", body: "Clear answers on system design." };

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await db.$disconnect();
});

describe("AC2: only the assigned referrer adds private notes, and only their author reads them", () => {
  it("adds notes for the assigned referrer, shown on their request page newest first", async () => {
    const { referrer, id } = await setup("notes");

    expect(await addPrivateNote(referrer, id, { body: "First impression: strong." })).toEqual({
      ok: true,
    });
    expect(await addPrivateNote(referrer, id, { body: "Asked a friend on the team." })).toEqual({
      ok: true,
    });

    const row = await getRequestForReferrer(referrer, id);
    expect(row?.privateNotes.map((note) => note.body)).toEqual([
      "Asked a friend on the team.",
      "First impression: strong.",
    ]);
  });

  it("never shows the referrer a note someone else wrote on the request", async () => {
    const { referrer, otherReferrer, id } = await setup("other-author");
    await db.privateNote.create({
      data: { requestId: id, authorId: otherReferrer.id, body: "Written by someone else." },
    });
    expect(await addPrivateNote(referrer, id, { body: "Mine." })).toEqual({ ok: true });

    const row = await getRequestForReferrer(referrer, id);

    expect(row?.privateNotes.map((note) => note.body)).toEqual(["Mine."]);
  });

  it("refuses the candidate, another referrer and an unknown id, and writes nothing", async () => {
    const { referrer, otherReferrer, candidate, id } = await setup("notes-refused");

    for (const user of [candidate, otherReferrer]) {
      expect(await addPrivateNote(user, id, { body: "Not mine to write." })).toEqual({
        ok: false,
        error: "NOT_FOUND",
      });
    }
    expect(await addPrivateNote(referrer, "does-not-exist", { body: "Nowhere." })).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
    expect(await db.privateNote.count({ where: { requestId: id } })).toBe(0);
  });
});

describe("AC3: a private note never reaches the candidate", () => {
  it("leaves no trace of a note in anything the candidate's pages load, while feedback does show", async () => {
    const { referrer, candidate, id } = await setup("leak");
    const secret = `SECRET-${run}`;
    expect(await addPrivateNote(referrer, id, { body: `Weak on algorithms. ${secret}` })).toEqual({
      ok: true,
    });
    await refer(referrer, id);
    expect(await addInterviewFeedback(referrer, id, feedback)).toEqual({ ok: true });

    const row = await findRequestForCandidatePage(id);
    if (!row) throw new Error("the request should exist");
    const view = toCandidateView(row, candidate);
    const list = await listMyRequests(candidate.id);

    for (const data of [row, view, list]) expect(JSON.stringify(data)).not.toContain(secret);
    expect(view.feedback.map((item) => item.title)).toEqual(["Phone screen"]);
  });
});

describe("AC4: interview feedback comes from the assigned referrer, once the request is referred", () => {
  it("is NOT_REFERRED_YET while pending or approved, and saved once referred", async () => {
    const { referrer, id } = await setup("feedback");

    expect(await addInterviewFeedback(referrer, id, feedback)).toEqual({
      ok: false,
      error: "NOT_REFERRED_YET",
    });
    expect(await moveRequest(referrer, id, APPROVED)).toEqual({ ok: true });
    expect(await addInterviewFeedback(referrer, id, feedback)).toEqual({
      ok: false,
      error: "NOT_REFERRED_YET",
    });
    expect(await moveRequest(referrer, id, REFERRED)).toEqual({ ok: true });
    expect(await addInterviewFeedback(referrer, id, feedback)).toEqual({ ok: true });

    expect(
      await db.interviewFeedback.findMany({
        where: { requestId: id },
        select: { round: true, title: true, body: true, authorId: true },
      }),
    ).toEqual([{ ...feedback, authorId: referrer.id }]);
  });

  it("gives the candidate, another referrer and an unknown id NOT_FOUND, never the stage", async () => {
    const { referrer, otherReferrer, candidate, id } = await setup("feedback-refused");

    for (const user of [candidate, otherReferrer]) {
      expect(await addInterviewFeedback(user, id, feedback)).toEqual({
        ok: false,
        error: "NOT_FOUND",
      });
    }
    expect(await addInterviewFeedback(referrer, "does-not-exist", feedback)).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
  });

  it("lists feedback on the referrer's page by round", async () => {
    const { referrer, id } = await setup("feedback-order");
    await refer(referrer, id);
    expect(
      await addInterviewFeedback(referrer, id, { round: 2, title: "Onsite", body: "Strong." }),
    ).toEqual({ ok: true });
    expect(await addInterviewFeedback(referrer, id, feedback)).toEqual({ ok: true });

    const row = await getRequestForReferrer(referrer, id);
    expect(row?.feedback.map((item) => [item.round, item.title])).toEqual([
      [1, "Phone screen"],
      [2, "Onsite"],
    ]);
  });
});

describe("#17: feedback on a CLOSED request only if it was referred", () => {
  it("is NOT_REFERRED_YET on a request withdrawn while pending or closed after approval (AC2)", async () => {
    const withdrawn = await setup("closed-pending");
    expect(await withdrawRequest(withdrawn.candidate, withdrawn.id)).toEqual({ ok: true });
    const closed = await setup("closed-approved");
    expect(await moveRequest(closed.referrer, closed.id, APPROVED)).toEqual({ ok: true });
    expect(await moveRequest(closed.referrer, closed.id, CLOSED)).toEqual({ ok: true });

    for (const { referrer, id } of [withdrawn, closed]) {
      expect(await addInterviewFeedback(referrer, id, feedback)).toEqual({
        ok: false,
        error: "NOT_REFERRED_YET",
      });
      expect(await db.interviewFeedback.count({ where: { requestId: id } })).toBe(0);
    }
  });

  it("is saved on a request closed after it was referred (AC1)", async () => {
    const { referrer, id } = await setup("closed-referred");
    await refer(referrer, id);
    expect(await moveRequest(referrer, id, CLOSED)).toEqual({ ok: true });

    expect(await addInterviewFeedback(referrer, id, feedback)).toEqual({ ok: true });
    expect(await db.interviewFeedback.count({ where: { requestId: id } })).toBe(1);
  });
});
