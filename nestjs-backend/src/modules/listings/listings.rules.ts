/**
 * Listing status machine and submit-time validation (pure, unit tested).
 * Every status change is a conditional update `WHERE status IN (from)`;
 * illegal transitions return 409 INVALID_TRANSITION.
 */
import type {
  CompensationType,
  ListingStatus,
  ListingType,
} from "@prisma/client";

export type ListingAction =
  | "submit"
  | "approve"
  | "reject"
  | "remove"
  | "close"
  | "complete"
  | "revise";

export const LISTING_TRANSITIONS: Record<
  ListingAction,
  { from: ListingStatus[]; to: ListingStatus }
> = {
  submit: { from: ["DRAFT", "REJECTED"], to: "UNDER_REVIEW" },
  approve: { from: ["UNDER_REVIEW"], to: "LIVE" },
  reject: { from: ["UNDER_REVIEW"], to: "REJECTED" },
  remove: { from: ["LIVE", "CLOSED", "UNDER_REVIEW"], to: "REMOVED" },
  close: { from: ["LIVE"], to: "CLOSED" },
  complete: { from: ["LIVE", "CLOSED"], to: "COMPLETED" },
  /** Editing a live post takes it offline until it is approved again. */
  revise: { from: ["LIVE"], to: "DRAFT" },
};

export const EDITABLE_STATUSES: ListingStatus[] = ["DRAFT", "REJECTED"];

export const canTransition = (
  action: ListingAction,
  from: ListingStatus,
): boolean => LISTING_TRANSITIONS[action].from.includes(from);

export const COLLAB_COMPENSATION: CompensationType[] = [
  "PAID",
  "BARTER",
  "AFFILIATE",
  "REIMBURSEMENT",
];
export const CASTING_COMPENSATION: CompensationType[] = ["PAID", "UNPAID"];

export interface ListingForValidation {
  type: ListingType;
  title: string;
  description: string;
  categoryCodes: string[];
  languageCodes: string[];
  cityIds: number[];
  isRemote: boolean;
  platforms: string[];
  compensationType: CompensationType | null;
  budgetMinPaise: bigint | null;
  budgetMaxPaise: bigint | null;
  barterDetails: string | null;
  barterValuePaise: bigint | null;
  affiliateTerms: string | null;
  reimbursementCapPaise: bigint | null;
  deliverables: unknown;
  applyBy: Date | null;
  shootStart: Date | null;
  shootEnd: Date | null;
  sceneDisclosureConfirmed: boolean;
  projectType: string | null;
  roles: {
    title: string;
    isChildRole: boolean;
    ageMin: number | null;
    ageMax: number | null;
    auditionRequired: boolean;
    auditionInstructions: string | null;
  }[];
}

function collabProblems(
  listing: ListingForValidation,
  problems: Record<string, string>,
): void {
  if (
    !listing.compensationType ||
    !COLLAB_COMPENSATION.includes(listing.compensationType)
  ) {
    problems.compensationType =
      "Choose Paid, Barter, Affiliate or Reimbursement";
  } else if (
    listing.compensationType === "PAID" &&
    (listing.budgetMinPaise === null || listing.budgetMaxPaise === null)
  ) {
    problems.budget = "Paid collaborations need a budget range";
  } else if (
    listing.compensationType === "BARTER" &&
    (!listing.barterDetails || listing.barterValuePaise === null)
  ) {
    problems.barter = "Barter needs the item and its value";
  } else if (
    listing.compensationType === "AFFILIATE" &&
    !listing.affiliateTerms
  ) {
    problems.affiliateTerms = "Affiliate collaborations need terms";
  } else if (
    listing.compensationType === "REIMBURSEMENT" &&
    listing.reimbursementCapPaise === null
  ) {
    problems.reimbursementCap = "Reimbursement needs a cap";
  }
  if (listing.platforms.length === 0)
    problems.platforms = "Choose at least one platform";
  if (!Array.isArray(listing.deliverables) || listing.deliverables.length === 0)
    problems.deliverables = "Add at least one deliverable";
}

function castingProblems(
  listing: ListingForValidation,
  problems: Record<string, string>,
): void {
  if (
    !listing.compensationType ||
    !CASTING_COMPENSATION.includes(listing.compensationType)
  ) {
    problems.compensationType = "Choose Paid or Unpaid";
  }
  if (!listing.projectType)
    problems.projectType =
      "Choose the project type (feature film, web series, ad or music video)";
  if (listing.roles.length === 0) problems.roles = "Add at least one role";
  listing.roles.forEach((role, index) => {
    if (role.isChildRole && (role.ageMax === null || role.ageMax >= 18)) {
      problems[`roles.${index}.ageMax`] =
        "Child roles need an age range under 18";
    }
    if (!role.isChildRole && role.ageMin !== null && role.ageMin < 18) {
      problems[`roles.${index}.isChildRole`] =
        "Roles for under-18s must be marked as child roles";
    }
    if (role.auditionRequired && !role.auditionInstructions) {
      problems[`roles.${index}.auditionInstructions`] =
        "Explain what the audition video should contain";
    }
  });
  if (!listing.sceneDisclosureConfirmed)
    problems.sceneDisclosureCodes =
      "Confirm the scene disclosures (an empty list is allowed)";
}

/** Fields that do not belong to this kind of post, or contradict each other. */
export function patchProblems(
  current: {
    type: ListingType;
    followerMin: bigint | null;
    followerMax: bigint | null;
  },
  input: {
    sceneDisclosureCodes?: string[];
    projectType?: string | null;
    adDisclosureText?: string | null;
    followerMin?: number | null;
    followerMax?: number | null;
  },
): Record<string, string> {
  const problems: Record<string, string> = {};
  if (current.type === "COLLAB") {
    if (input.sceneDisclosureCodes?.length)
      problems.sceneDisclosureCodes =
        "Only casting calls have scene disclosures";
    if (input.projectType)
      problems.projectType = "Only casting calls have a project type";
  } else if (input.adDisclosureText)
    problems.adDisclosureText = "Only collabs have an #ad disclosure";
  const merged = (next: number | null | undefined, stored: bigint | null) =>
    next === undefined ? stored : next;
  const min = merged(input.followerMin, current.followerMin);
  const max = merged(input.followerMax, current.followerMax);
  if (min !== null && max !== null && Number(min) > Number(max))
    problems.followerMax = "Maximum followers must not be below the minimum";
  return problems;
}

/** Field → problem; empty object means the listing can be submitted. */
export function submitProblems(
  listing: ListingForValidation,
  today: Date = new Date(),
): Record<string, string> {
  const problems: Record<string, string> = {};
  if (listing.title.trim().length < 5)
    problems.title = "Add a title (at least 5 characters)";
  if (listing.description.trim().length < 20)
    problems.description = "Describe the opportunity (at least 20 characters)";
  if (listing.categoryCodes.length === 0)
    problems.categoryCodes = "Choose at least one category";
  if (listing.languageCodes.length === 0)
    problems.languageCodes = "Choose at least one language";
  if (listing.cityIds.length === 0 && !listing.isRemote)
    problems.cityIds = "Choose a city or mark it remote";
  const startOfToday = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  if (!listing.applyBy || listing.applyBy < startOfToday)
    problems.applyBy = "Set an apply-by date in the future";
  if (
    listing.shootStart &&
    listing.shootEnd &&
    listing.shootStart > listing.shootEnd
  )
    problems.shootEnd = "Shoot end must be after the start";
  if (
    listing.budgetMinPaise !== null &&
    listing.budgetMaxPaise !== null &&
    listing.budgetMinPaise > listing.budgetMaxPaise
  ) {
    problems.budget = "Minimum budget must not exceed the maximum";
  }
  if (listing.type === "COLLAB") collabProblems(listing, problems);
  else castingProblems(listing, problems);
  return problems;
}
