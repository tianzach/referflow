"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { RequestStatus, Role } from "@/generated/prisma/enums";
import { canSubmitRequest, canViewRequest } from "@/lib/auth/policy";
import { db } from "@/lib/db";
import {
  newReferralRequestSchema,
  type NewReferralRequestInput,
} from "@/lib/referrals/request-input";
import { transition } from "@/lib/referrals/status-machine";
import type { PlanError } from "@/lib/referrals/submit";
import { requireUser } from "@/server/session";
import { submitRequest } from "@/server/submit-request";

export type NewRequestField = keyof NewReferralRequestInput;
export type NewRequestValues = Record<NewRequestField, string>;
export type NewRequestState =
  | {
      values: NewRequestValues;
      fieldErrors: Partial<Record<NewRequestField, string>>;
      formError?: string;
    }
  | undefined;

const FIELDS: readonly NewRequestField[] = [
  "referrerId",
  "company",
  "roleTitle",
  "jobDescription",
  "jobUrl",
  "resumeUrl",
  "candidateNote",
];

/** One plain message per field (AC2); Zod's defaults read like a developer error. */
const FIELD_MESSAGES: Record<NewRequestField, string> = {
  referrerId: "Choose a referrer.",
  company: "Choose one of this referrer's companies.",
  roleTitle: "Enter the role title (up to 120 characters).",
  jobDescription: "Paste the job description (50 to 20,000 characters).",
  jobUrl: "Enter the link to the job posting. It must start with https://.",
  resumeUrl: "Enter a link to your resume. It must start with https://.",
  candidateNote: "Keep the note under 1,000 characters.",
};

const PLAN_ERRORS: Record<PlanError, { field?: NewRequestField; message: string }> = {
  REFERRER_NOT_FOUND: { field: "referrerId", message: "Choose a referrer from the list." },
  NOT_ACCEPTING: {
    field: "referrerId",
    message: "This referrer isn't accepting requests right now. Choose another one.",
  },
  COMPANY_NOT_OFFERED: { field: "company", message: FIELD_MESSAGES.company },
  DUPLICATE_ACTIVE_REQUEST: {
    message:
      "You already have an open request to this referrer for this role. You can follow it from My requests.",
  },
};

function readValues(form: FormData): NewRequestValues {
  const entries = FIELDS.map((field) => {
    const value = form.get(field);
    return [field, typeof value === "string" ? value : ""] as const;
  });
  return Object.fromEntries(entries) as NewRequestValues;
}

/**
 * Submit a referral request (AC1, AC2): authenticate → validate → authorize → domain plan →
 * persist (`submitRequest`: the request and its first StatusChange in one transaction).
 */
export async function submitRequestAction(
  _previous: NewRequestState,
  form: FormData,
): Promise<NewRequestState> {
  const user = await requireUser(Role.CANDIDATE);
  if (!canSubmitRequest(user).ok) redirect("/");

  const values = readValues(form);
  const parsed = newReferralRequestSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<NewRequestField, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as NewRequestField;
      fieldErrors[field] = FIELD_MESSAGES[field];
    }
    return { values, fieldErrors };
  }

  const outcome = await submitRequest(user, parsed.data);
  if (!outcome.ok) {
    const { field, message } = PLAN_ERRORS[outcome.error];
    return field
      ? { values, fieldErrors: { [field]: message } }
      : { values, fieldErrors: {}, formError: message };
  }
  redirect(`/candidate/requests/${outcome.id}`);
}

const WITHDRAW_REASON = "Withdrawn by the candidate";

const withdrawInput = z.object({ requestId: z.string().trim().min(1).max(64) });

/**
 * Withdraw a request (AC5). The status machine decides whether the owner may close it; the update
 * also matches the status it was read in, so a request that moved on meanwhile isn't closed.
 * Anything not allowed is a silent no-op: the refreshed page shows the real state.
 */
export async function withdrawRequestAction(form: FormData): Promise<void> {
  const user = await requireUser(Role.CANDIDATE);
  const parsed = withdrawInput.safeParse({ requestId: form.get("requestId") });
  if (!parsed.success) return;

  const request = await db.referralRequest.findUnique({
    where: { id: parsed.data.requestId },
    select: { id: true, candidateId: true, referrerId: true, status: true },
  });
  if (!request || !canViewRequest(user, request).ok) return;

  const move = transition(request, user, RequestStatus.CLOSED, { reason: WITHDRAW_REASON });
  if (move.ok) {
    await db.$transaction(async (tx) => {
      const updated = await tx.referralRequest.updateMany({
        where: { id: request.id, status: request.status },
        data: { status: RequestStatus.CLOSED },
      });
      if (updated.count === 1) await tx.statusChange.create({ data: move.change });
    });
  }
  refresh();
}
