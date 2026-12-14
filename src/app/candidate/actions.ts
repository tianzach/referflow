"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Role } from "@/generated/prisma/enums";
import type { AssistantFieldErrors } from "@/lib/assistant/input";
import type { AssistantOutput } from "@/lib/assistant/output";
import { canSubmitRequest } from "@/lib/auth/policy";
import {
  newReferralRequestSchema,
  type NewReferralRequestInput,
} from "@/lib/referrals/request-input";
import type { PlanError } from "@/lib/referrals/submit";
import { analyzeForCandidate } from "@/server/assistant";
import { requireUser } from "@/server/session";
import { submitRequest } from "@/server/submit-request";
import { withdrawRequest } from "@/server/withdraw-request";

export type NewRequestField = keyof NewReferralRequestInput;
type NewRequestValues = Record<NewRequestField, string>;
export type NewRequestState =
  | {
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
    return { fieldErrors };
  }

  const outcome = await submitRequest(user, parsed.data);
  if (!outcome.ok) {
    const { field, message } = PLAN_ERRORS[outcome.error];
    return field ? { fieldErrors: { [field]: message } } : { fieldErrors: {}, formError: message };
  }
  redirect(`/candidate/requests/${outcome.id}`);
}

const withdrawInput = z.object({ requestId: z.string().trim().min(1).max(64) });

/**
 * Withdraw a request (AC5). `withdrawRequest` checks ownership and the status machine and only
 * closes the request if its status is unchanged. Anything refused is a silent no-op: the
 * refreshed page shows the real state, and someone else's request looks like a missing one.
 */
export async function withdrawRequestAction(form: FormData): Promise<void> {
  const user = await requireUser(Role.CANDIDATE);
  const parsed = withdrawInput.safeParse({ requestId: form.get("requestId") });
  if (parsed.success) await withdrawRequest(user, parsed.data.requestId);
  refresh();
}

export type AssistantState =
  | { status: "ok"; value: AssistantOutput }
  | { status: "error"; message: string; fieldErrors?: AssistantFieldErrors };

/**
 * Run the AI referral assistant for the signed-in candidate (#50). The input comes from the
 * client, so it is untrusted: `analyzeForCandidate` validates it, checks the policy and the rate
 * limit, and returns only a validated analysis or an error code, turned into a message here.
 */
export async function analyzeWithAssistantAction(input: unknown): Promise<AssistantState> {
  const user = await requireUser(Role.CANDIDATE);
  const outcome = await analyzeForCandidate(user, input);
  if (outcome.ok) return { status: "ok", value: outcome.value };
  switch (outcome.error) {
    case "INVALID_INPUT":
      return {
        status: "error",
        message: "Check the job description and your background.",
        fieldErrors: outcome.fieldErrors,
      };
    case "RATE_LIMITED": {
      const minutes = Math.max(1, Math.ceil((outcome.retryAt.getTime() - Date.now()) / 60_000));
      return {
        status: "error",
        message: `You’ve used the assistant 5 times in the last hour. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      };
    }
    case "OFF":
      return { status: "error", message: "The AI assistant isn’t turned on for this site." };
    case "INVALID_OUTPUT":
      return {
        status: "error",
        message: "The assistant’s answer didn’t pass our checks, so it isn’t shown. Try again.",
      };
    case "AGENT_FAILED":
    case "FORBIDDEN":
      return {
        status: "error",
        message: "The assistant couldn’t finish this time. Try again in a minute.",
      };
  }
}
