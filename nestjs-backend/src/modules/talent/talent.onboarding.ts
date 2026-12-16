/**
 * Talent onboarding step machine (pure, unit tested):
 *   BASIC_DETAILS → CATEGORIES → INTERESTS → CREATOR? → CASTING? → RATES → KYC → DONE
 * Creator/Casting steps depend on the chosen categories' tracks. KYC is
 * required: accounts are approved by an admin after reviewing the ID (a
 * rejected ID brings the member back to this step), and applying waits for it.
 * Once the ID is submitted the member is DONE and enters the app; steps that
 * are still incomplete stay in `missing` so the profile can be finished later.
 */
import type { OnboardingStep } from "@prisma/client";

export interface TalentOnboardingState {
  basic: {
    displayName: string;
    gender: string | null;
    dob: Date | null;
    cityId: number | null;
    languageCount: number;
    isMinor: boolean;
    guardianName: string | null;
  };
  categoryCount: number;
  tracks: { creator: boolean; casting: boolean };
  interestCount: number;
  creator: { socialAccounts: number; niches: number; sampleReels: number };
  casting: {
    heightCm: number | null;
    bodyType: string | null;
    screenAge: boolean;
    castingPhotos: number;
    sceneComfortConfirmed: boolean;
  };
  rates: {
    minRatePaise: bigint | null;
    dayRatePaise: bigint | null;
    rateCardEntries: number;
  };
  kycSubmitted: boolean;
}

export interface OnboardingStatus {
  step: OnboardingStep;
  completedSteps: OnboardingStep[];
  missing: { step: OnboardingStep; fields: string[]; optional?: boolean }[];
}

function missingBasic(s: TalentOnboardingState["basic"]): string[] {
  const fields: string[] = [];
  if (!s.displayName.trim()) fields.push("displayName");
  if (!s.gender) fields.push("gender");
  if (!s.dob) fields.push("dob");
  if (!s.cityId) fields.push("cityId");
  if (s.languageCount === 0) fields.push("languageCodes");
  if (s.isMinor && !s.guardianName) fields.push("guardian");
  return fields;
}

export function creatorMissing(s: TalentOnboardingState["creator"]): string[] {
  const fields: string[] = [];
  if (s.socialAccounts < 1) fields.push("socialAccounts");
  if (s.niches < 1) fields.push("nicheCodes");
  if (s.sampleReels < 2) fields.push("sampleReels");
  return fields;
}

export function castingMissing(s: TalentOnboardingState["casting"]): string[] {
  const fields: string[] = [];
  if (!s.heightCm) fields.push("heightCm");
  if (!s.bodyType) fields.push("bodyType");
  if (!s.screenAge) fields.push("screenAge");
  if (s.castingPhotos < 3) fields.push("castingPhotos");
  if (!s.sceneComfortConfirmed) fields.push("sceneComfortCodes");
  return fields;
}

export function computeTalentOnboarding(
  state: TalentOnboardingState,
): OnboardingStatus {
  const steps: {
    step: OnboardingStep;
    fields: string[];
    optional?: boolean;
  }[] = [
    { step: "BASIC_DETAILS", fields: missingBasic(state.basic) },
    {
      step: "CATEGORIES",
      fields: state.categoryCount > 0 ? [] : ["categoryCodes"],
    },
    {
      step: "INTERESTS",
      fields: state.interestCount > 0 ? [] : ["interestCodes"],
    },
  ];
  if (state.tracks.creator)
    steps.push({ step: "CREATOR", fields: creatorMissing(state.creator) });
  if (state.tracks.casting)
    steps.push({ step: "CASTING", fields: castingMissing(state.casting) });

  const rateFields: string[] = [];
  if (
    state.tracks.creator &&
    state.rates.rateCardEntries === 0 &&
    state.rates.minRatePaise === null
  )
    rateFields.push("rateCard");
  if (state.tracks.casting && state.rates.dayRatePaise === null)
    rateFields.push("dayRatePaise");
  steps.push({ step: "RATES", fields: rateFields });
  steps.push({
    step: "KYC",
    fields: state.kycSubmitted ? [] : ["kycSubmission"],
  });

  const completedSteps = steps
    .filter((s) => s.fields.length === 0)
    .map((s) => s.step);
  const firstRequired = state.kycSubmitted
    ? undefined
    : steps.find((s) => !s.optional && s.fields.length > 0);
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

/** Age in whole years on `at`, computed in Asia/Kolkata calendar days. */
export function ageOn(dob: Date, at: Date = new Date()): number {
  const ist = new Date(at.getTime() + 330 * 60_000);
  let age = ist.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    ist.getUTCMonth() < dob.getUTCMonth() ||
    (ist.getUTCMonth() === dob.getUTCMonth() &&
      ist.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/** Profile completeness 0–100 for search ranking and the profile meter. */
export function completeness(
  state: TalentOnboardingState,
  hasPhoto: boolean,
  hasBio: boolean,
): number {
  let score = 0;
  if (missingBasic(state.basic).length === 0) score += 25;
  if (hasPhoto) score += 10;
  if (hasBio) score += 5;
  if (state.categoryCount > 0) score += 10;
  if (state.interestCount > 0) score += 5;
  const trackScores: number[] = [];
  if (state.tracks.creator)
    trackScores.push(creatorMissing(state.creator).length === 0 ? 1 : 0);
  if (state.tracks.casting)
    trackScores.push(castingMissing(state.casting).length === 0 ? 1 : 0);
  if (trackScores.length > 0)
    score += Math.round(
      (25 * trackScores.reduce((a, b) => a + b, 0)) / trackScores.length,
    );
  if (
    state.rates.minRatePaise !== null ||
    state.rates.dayRatePaise !== null ||
    state.rates.rateCardEntries > 0
  )
    score += 10;
  if (state.kycSubmitted) score += 10;
  return Math.min(100, score);
}
