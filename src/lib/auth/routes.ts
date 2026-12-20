/**
 * Where a signed-in member belongs: staff → admin panel (the panel itself
 * redirects to MFA enrolment when the API requires it), companies → onboarding
 * until the profile and business proof are submitted, talent
 * → profile setup until it is done, then their dashboard (same accounts and
 * features as the mobile app).
 */
import type { PublicMember } from "@/lib/api/types";
import { safeNextPath } from "@/lib/safe-redirect";

export const COMPANY_HOME = "/company";
export const TALENT_HOME = "/home";
export const ADMIN_HOME = "/admin";
/** Shared sign-in for talent and company members (staff use STAFF_SIGN_IN). */
export const MEMBER_SIGN_IN = "/auth/sign-in";
export const STAFF_SIGN_IN = "/auth/staff";
export const MFA_SETUP = "/auth/staff/mfa-setup";

export function isStaffMember(user: Pick<PublicMember, "role">): boolean {
  return user.role === "Admin" || user.role === "Support";
}

export function companyNeedsOnboarding(
  user: Pick<PublicMember, "onboardingStep">,
): boolean {
  return (
    user.onboardingStep === "COMPANY_PROFILE" ||
    user.onboardingStep === "WORK_EMAIL" ||
    user.onboardingStep === "VERIFICATION" ||
    user.onboardingStep === "ROLE"
  );
}

export function talentNeedsOnboarding(
  user: Pick<PublicMember, "onboardingStep">,
): boolean {
  return user.onboardingStep !== "DONE";
}

export function homeFor(
  user: Pick<PublicMember, "role" | "accountType" | "onboardingStep">,
  next?: string | null,
): string {
  const safe = safeNextPath(next ?? null);
  if (isStaffMember(user)) {
    return safe?.startsWith("/admin") ? safe : ADMIN_HOME;
  }
  if (user.accountType === "COMPANY") {
    if (companyNeedsOnboarding(user)) return "/company/onboarding";
    return safe?.startsWith("/company") ? safe : COMPANY_HOME;
  }
  if (user.accountType === "TALENT") {
    if (talentNeedsOnboarding(user)) return "/home/onboarding";
    return safe?.startsWith("/home") ? safe : TALENT_HOME;
  }
  return "/download?from=web";
}

/** Allow browsing at the last verification step, without granting verified capabilities. */
export function canBrowseBeforeVerification(
  step: PublicMember["onboardingStep"],
): boolean {
  return step === "KYC" || step === "VERIFICATION";
}

/** Before verification, incomplete profiles may explore listings and resume setup. */
export function canBrowseTalentRoute(
  step: PublicMember["onboardingStep"],
  pathname: string,
) {
  return (
    step === "DONE" ||
    step === "KYC" ||
    pathname === "/home" ||
    pathname === "/home/opportunities" ||
    pathname.startsWith("/home/listing/") ||
    pathname === "/home/support" ||
    pathname.startsWith("/home/support/")
  );
}

/** Before business verification, incomplete company accounts may explore the workspace and resume setup. */
export function canBrowseCompanyRoute(
  step: PublicMember["onboardingStep"],
  pathname: string,
) {
  return (
    step === "DONE" ||
    step === "VERIFICATION" ||
    pathname === "/company" ||
    pathname === "/company/talent" ||
    pathname.startsWith("/company/talent/") ||
    pathname === "/company/support" ||
    pathname.startsWith("/company/support/")
  );
}
