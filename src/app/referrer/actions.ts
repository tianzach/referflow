"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { Role } from "@/generated/prisma/enums";
import {
  parseReferrerProfile,
  type ProfileFieldErrors,
  type ReferrerProfileForm,
} from "@/lib/referrals/profile-input";
import { saveOwnProfile } from "@/server/referrer-profile";
import { requireUser } from "@/server/session";

/**
 * `savedAt` keys the form: it changes only when a save succeeds, so the fields remount with the
 * stored values then, and a refused save keeps what the referrer typed.
 */
export type ProfileFormState =
  | { status: "invalid"; fieldErrors: ProfileFieldErrors; savedAt?: number }
  | { status: "saved"; savedAt: number; values: ReferrerProfileForm }
  | undefined;

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value : "");

/**
 * Save the signed-in referrer's profile (#33 AC2, AC3): authenticate → validate (AC1) → policy
 * and upsert (`saveOwnProfile`) → refresh the page. The owner is the session user; the form
 * carries no id.
 */
export async function saveProfileAction(
  previous: ProfileFormState,
  form: FormData,
): Promise<ProfileFormState> {
  const user = await requireUser(Role.REFERRER);
  const parsed = parseReferrerProfile({
    headline: text(form.get("headline")),
    companies: text(form.get("companies")),
    monthlyQuota: text(form.get("monthlyQuota")),
    acceptingRequests: form.get("acceptingRequests") === "on",
  });
  if (!parsed.ok) {
    return { status: "invalid", fieldErrors: parsed.error.fieldErrors, savedAt: previous?.savedAt };
  }

  const outcome = await saveOwnProfile(user, parsed.value);
  if (!outcome.ok) redirect("/");
  refresh();

  const { headline, companies, monthlyQuota, acceptingRequests } = parsed.value;
  return {
    status: "saved",
    savedAt: Date.now(),
    values: {
      headline: headline ?? "",
      companies: companies.join("\n"),
      monthlyQuota: String(monthlyQuota),
      acceptingRequests,
    },
  };
}
