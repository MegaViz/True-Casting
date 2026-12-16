/**
 * Company onboarding: COMPANY_PROFILE → WORK_EMAIL → VERIFICATION → DONE.
 * Work email confirmation is optional (the Figma flow is profile, then
 * business proof). Business proof is required: DONE needs a complete profile
 * (name, representative, category, city, work email) and a verification that
 * is under review or approved; a rejected one brings the company back here.
 */
import type { CompanyVerificationStatus } from "@prisma/client";
import type { OnboardingStatus } from "../talent/talent.onboarding";

export interface CompanyOnboardingState {
  companyName: string;
  representativeName: string | null;
  designation: string | null;
  categoryCode: string | null;
  cityId: number | null;
  workEmail: string | null;
  workEmailVerified: boolean;
  verificationStatus: CompanyVerificationStatus;
}

export function computeCompanyOnboarding(
  state: CompanyOnboardingState,
): OnboardingStatus {
  const profileFields = [
    !state.companyName.trim() && "companyName",
    !state.representativeName && "representativeName",
    !state.workEmail && "workEmail",
    !state.categoryCode && "categoryCode",
    !state.cityId && "cityId",
  ].filter((f): f is string => Boolean(f));
  const steps = [
    { step: "COMPANY_PROFILE" as const, fields: profileFields },
    {
      step: "WORK_EMAIL" as const,
      fields: state.workEmail && state.workEmailVerified ? [] : ["workEmail"],
      optional: true,
    },
    {
      step: "VERIFICATION" as const,
      fields:
        state.verificationStatus === "UNDER_REVIEW" ||
        state.verificationStatus === "VERIFIED"
          ? []
          : ["businessProof"],
    },
  ];
  const completedSteps = steps
    .filter((s) => s.fields.length === 0)
    .map((s) => s.step);
  const firstRequired = steps.find((s) => !s.optional && s.fields.length > 0);
  return {
    step: firstRequired?.step ?? "DONE",
    completedSteps: firstRequired
      ? completedSteps
      : [...completedSteps, "DONE"],
    missing: steps
      .filter((s) => s.fields.length > 0)
      .map(({ step, fields, optional }) => ({
        step,
        fields,
        ...(optional ? { optional } : {}),
      })),
  };
}

const FREEMAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "rediffmail.com",
  "protonmail.com",
  "proton.me",
  "aol.com",
  "gmx.com",
  "mail.com",
  "yandex.com",
  "zohomail.in",
]);

export const isFreemail = (email: string): boolean =>
  FREEMAIL.has(email.split("@")[1]?.toLowerCase() ?? "");
