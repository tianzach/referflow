import { z } from "zod";
import { normalize } from "./quota";

/** The profile form as the action reads it: text fields, plus the checkbox as a boolean. */
export type ReferrerProfileForm = {
  headline: string;
  companies: string;
  monthlyQuota: string;
  acceptingRequests: boolean;
};

/** What a referrer's profile is saved as. */
export type ReferrerProfileInput = {
  headline: string | null;
  companies: string[];
  monthlyQuota: number;
  acceptingRequests: boolean;
};

export type ProfileFieldErrors = Partial<Record<keyof ReferrerProfileForm, string>>;
export type ProfileResult =
  | { ok: true; value: ReferrerProfileInput }
  | { ok: false; error: { fieldErrors: ProfileFieldErrors } };

const HEADLINE_TOO_LONG = "Keep the headline to 120 characters.";
const TOO_MANY_COMPANIES = "List at most 20 companies.";
const COMPANY_TOO_LONG = "Keep each company name to 100 characters.";
const COMPANY_NEEDED = "Add at least one company, or stop accepting requests.";
const QUOTA_RANGE = "Enter a whole number from 1 to 50.";

const headlineSchema = z
  .string()
  .trim()
  .max(120, HEADLINE_TOO_LONG)
  .transform((headline) => headline || null);

/**
 * One company per line, as typed but trimmed and with inner whitespace collapsed. A line that
 * the quota guard would match to an earlier one is dropped, so the first spelling is kept.
 */
function companyLines(text: string): string[] {
  const seen = new Set<string>();
  const companies: string[] = [];
  for (const line of text.split(/\r\n|\r|\n/)) {
    const company = line.trim().replace(/\s+/g, " ");
    const key = normalize(company);
    if (!company || seen.has(key)) continue;
    seen.add(key);
    companies.push(company);
  }
  return companies;
}

// 100 characters is the limit of a request's company (request-input.ts), so every company
// listed here can also be submitted.
const companiesSchema = z
  .string()
  .transform(companyLines)
  .pipe(z.array(z.string().max(100, COMPANY_TOO_LONG)).max(20, TOO_MANY_COMPANIES));

const quotaSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, QUOTA_RANGE)
  .transform(Number)
  .pipe(z.number().min(1, QUOTA_RANGE).max(50, QUOTA_RANGE));

/** AC1: validate the profile form; on failure, one message per invalid field. */
export function parseReferrerProfile(form: ReferrerProfileForm): ProfileResult {
  const headline = headlineSchema.safeParse(form.headline);
  const companies = companiesSchema.safeParse(form.companies);
  const monthlyQuota = quotaSchema.safeParse(form.monthlyQuota);

  const fieldErrors: ProfileFieldErrors = {};
  if (!headline.success) fieldErrors.headline = headline.error.issues[0].message;
  if (!companies.success) fieldErrors.companies = companies.error.issues[0].message;
  else if (form.acceptingRequests && companies.data.length === 0) {
    fieldErrors.companies = COMPANY_NEEDED;
  }
  if (!monthlyQuota.success) fieldErrors.monthlyQuota = monthlyQuota.error.issues[0].message;

  if (!headline.success || !companies.success || !monthlyQuota.success || fieldErrors.companies) {
    return { ok: false, error: { fieldErrors } };
  }
  return {
    ok: true,
    value: {
      headline: headline.data,
      companies: companies.data,
      monthlyQuota: monthlyQuota.data,
      acceptingRequests: form.acceptingRequests,
    },
  };
}
