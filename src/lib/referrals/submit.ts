import { RequestStatus } from "@/generated/prisma/enums";
import type { ReferralRequestModel } from "@/generated/prisma/models";
import {
  canSubmitRequest,
  normalize,
  type ExistingRequest,
  type SubmitError,
  type SubmitReferrer,
} from "./quota";
import type { NewReferralRequestInput } from "./request-input";

export type PlanError = "REFERRER_NOT_FOUND" | SubmitError;

/** What the submit action writes, in one transaction: the request and its first audit row. */
export type NewRequestPlan = {
  request: Pick<
    ReferralRequestModel,
    | "candidateId"
    | "referrerId"
    | "company"
    | "roleTitle"
    | "jobDescription"
    | "jobUrl"
    | "resumeUrl"
    | "candidateNote"
    | "status"
  >;
  firstChange: { from: null; to: typeof RequestStatus.PENDING; actorId: string; reason: null };
};

export type PlanResult = { ok: true; value: NewRequestPlan } | { ok: false; error: PlanError };

/**
 * Turn a validated submission into the rows to create (AC1), or say why it is refused (AC2).
 * `referrer` is the profile of `input.referrerId` (null when there is none); `existing` is the
 * candidate's requests to that referrer. Quota is not checked here: it applies when approving.
 */
export function planNewRequest(
  candidateId: string,
  input: NewReferralRequestInput,
  referrer: SubmitReferrer | null,
  existing: readonly ExistingRequest[],
): PlanResult {
  if (!referrer) return { ok: false, error: "REFERRER_NOT_FOUND" };
  if (referrer.userId !== input.referrerId) {
    throw new Error("planNewRequest: the referrer profile is not the one the input names");
  }

  const allowed = canSubmitRequest(candidateId, referrer, input, existing);
  if (!allowed.ok) return allowed;

  const company = referrer.companies.find((name) => normalize(name) === normalize(input.company));
  // Stryker disable all: unreachable. canSubmitRequest has already returned COMPANY_NOT_OFFERED, so this only guards a programmer error. The second lookup would go if canSubmitRequest returned the matched name.
  if (company === undefined) {
    throw new Error("planNewRequest: canSubmitRequest accepted an unoffered company");
  }
  // Stryker restore all

  return {
    ok: true,
    value: {
      request: {
        candidateId,
        referrerId: referrer.userId,
        company,
        roleTitle: input.roleTitle,
        jobDescription: input.jobDescription,
        jobUrl: input.jobUrl,
        resumeUrl: input.resumeUrl,
        candidateNote: input.candidateNote || null,
        status: RequestStatus.PENDING,
      },
      firstChange: { from: null, to: RequestStatus.PENDING, actorId: candidateId, reason: null },
    },
  };
}
