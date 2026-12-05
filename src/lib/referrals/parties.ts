import { Role } from "@/generated/prisma/enums";

/** The signed-in user as domain and policy code see it. */
export type Actor = { id: string; role: Role };

/** The two users a request is between. */
export type RequestParties = { candidateId: string; referrerId: string };

/** Who an actor is relative to a request. */
export type Party = "owner" | "assignedReferrer";

/**
 * Role and id must both match, so a referrer whose id equals `candidateId` is not the owner.
 * Shared by the status machine and the policy layer (`src/lib/auth/policy.ts`).
 */
export function partyOf(request: RequestParties, actor: Actor): Party | null {
  if (actor.role === Role.CANDIDATE && actor.id === request.candidateId) return "owner";
  if (actor.role === Role.REFERRER && actor.id === request.referrerId) return "assignedReferrer";
  return null;
}
