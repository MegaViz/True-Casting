/**
 * Capability decorators enforced by AccessGuard (after JwtAuthGuard).
 *  - @AccountType("TALENT" | "COMPANY")
 *  - @RequireVerifiedCompany()   company_profiles.verification_status = VERIFIED
 *  - @RequireOnboarded()         onboarding_step = DONE
 *  - @Permission("reports.resolve")  static staff permission map
 *  - @AllowSuspended()           reachable by SUSPENDED members (read-only allow-list)
 *  - @AllowWithoutMfa()          reachable by staff who have not enrolled MFA yet
 *  - @RequireReauth()            the member proved themselves in the last 10 minutes (403 REAUTH_REQUIRED)
 */
import { SetMetadata } from "@nestjs/common";
import type { AccountType as AccountTypeEnum } from "@prisma/client";
import type { Permission as PermissionName } from "../auth/permissions";

export const ACCOUNT_TYPE_KEY = "access:accountType";
export const VERIFIED_COMPANY_KEY = "access:verifiedCompany";
export const COMPANY_OWNER_KEY = "access:companyOwner";
export const ONBOARDED_KEY = "access:onboarded";
export const PERMISSION_KEY = "access:permission";
export const ALLOW_SUSPENDED_KEY = "access:allowSuspended";
export const ALLOW_WITHOUT_MFA_KEY = "access:allowWithoutMfa";
export const REQUIRE_REAUTH_KEY = "access:requireReauth";

export const AccountType = (type: AccountTypeEnum) =>
  SetMetadata(ACCOUNT_TYPE_KEY, type);
export const RequireVerifiedCompany = () =>
  SetMetadata(VERIFIED_COMPANY_KEY, true);
export const CompanyOwner = () => SetMetadata(COMPANY_OWNER_KEY, true);
export const RequireOnboarded = () => SetMetadata(ONBOARDED_KEY, true);
export const Permission = (permission: PermissionName) =>
  SetMetadata(PERMISSION_KEY, permission);
export const AllowSuspended = () => SetMetadata(ALLOW_SUSPENDED_KEY, true);
export const AllowWithoutMfa = () => SetMetadata(ALLOW_WITHOUT_MFA_KEY, true);
export const RequireReauth = () => SetMetadata(REQUIRE_REAUTH_KEY, true);
