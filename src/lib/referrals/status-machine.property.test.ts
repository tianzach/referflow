import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import { allowedTransitions, isTerminal, transition, type Actor } from "./status-machine";

/**
 * #56 AC5, property-based: for any request, actor, target and reason, the status machine only
 * moves forward from where the request is, through a move it would also offer as a button.
 */

const REQUEST = { id: "req-1", candidateId: "cand-1", referrerId: "ref-1" };
const status = fc.constantFrom(...Object.values(RequestStatus));
const actor: fc.Arbitrary<Actor> = fc.constantFrom(
  { id: "cand-1", role: Role.CANDIDATE },
  { id: "ref-1", role: Role.REFERRER },
  { id: "cand-2", role: Role.CANDIDATE },
  { id: "ref-2", role: Role.REFERRER },
  // Same id as a party but the other role: never that party.
  { id: "cand-1", role: Role.REFERRER },
  { id: "ref-1", role: Role.CANDIDATE },
);
const reason = fc.option(fc.string({ unit: "grapheme", maxLength: 20 }), { nil: undefined });

describe("#56 AC5: the status machine only makes moves it offers", () => {
  it("starts every successful move from the request's status, through an offered move", () => {
    fc.assert(
      fc.property(status, actor, status, reason, (from, who, to, why) => {
        const request = { ...REQUEST, status: from };
        const result = transition(request, who, to, { reason: why });
        if (!result.ok) return;

        expect(result.change.from).toBe(from);
        expect(result.change.to).toBe(to);
        expect(result.change.actorId).toBe(who.id);
        expect(allowedTransitions(request, who)).toContain(to);
      }),
      { numRuns: 2000 },
    );
  });

  it("never moves a request out of a terminal status", () => {
    // The terminal statuses from docs/architecture.md, listed here rather than asked of isTerminal:
    // an edge added out of DECLINED would also make isTerminal skip it.
    const terminal = fc.constantFrom(
      RequestStatus.DECLINED,
      RequestStatus.OFFER,
      RequestStatus.CLOSED,
    );
    fc.assert(
      fc.property(terminal, actor, status, reason, (from, who, to, why) => {
        expect(isTerminal(from)).toBe(true);
        expect(transition({ ...REQUEST, status: from }, who, to, { reason: why }).ok).toBe(false);
        expect(allowedTransitions({ ...REQUEST, status: from }, who)).toEqual([]);
      }),
      { numRuns: 1000 },
    );
  });

  it("never offers or makes a move back to PENDING", () => {
    fc.assert(
      fc.property(status, actor, reason, (from, who, why) => {
        const request = { ...REQUEST, status: from };
        expect(allowedTransitions(request, who)).not.toContain(RequestStatus.PENDING);
        expect(transition(request, who, RequestStatus.PENDING, { reason: why }).ok).toBe(false);
      }),
      { numRuns: 1000 },
    );
  });
});
