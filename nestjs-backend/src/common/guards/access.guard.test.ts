import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { envConfig } from "../../config/env.validation";
import type { FeatureFlagsService } from "../../core/config/feature-flags.service";
import type { SecurityPolicyService } from "../../core/config/security-policy.service";
import type { RedisService } from "../../core/redis/redis.service";
import type { AuthUser } from "../auth/auth-user";
import {
  AccountType,
  AllowSuspended,
  AllowWithoutMfa,
  CompanyOwner,
  Permission,
  RequireOnboarded,
  RequireVerifiedCompany,
} from "../decorators/access.decorators";
import { AccessGuard } from "./access.guard";

interface Case {
  name: string;
  user?: Partial<AuthUser>;
  metadata?: ClassDecorator[];
  maintenance?: boolean;
  error?: string;
}

const cases: Case[] = [
  { name: "active member" },
  { name: "pending deletion", user: { status: "PENDING_DELETION" } },
  { name: "deleted", user: { status: "DELETED" }, error: "ACCOUNT_DELETED" },
  {
    name: "blocked",
    user: { status: "BLOCKED" },
    maintenance: true,
    error: "ACCOUNT_BLOCKED",
  },
  {
    name: "suspended",
    user: { status: "SUSPENDED" },
    error: "ACCOUNT_SUSPENDED",
  },
  {
    name: "suspended read",
    user: { status: "SUSPENDED" },
    metadata: [AllowSuspended()],
  },
  {
    name: "member during maintenance",
    maintenance: true,
    error: "MAINTENANCE",
  },
  {
    name: "staff during maintenance",
    maintenance: true,
    user: { role: "Admin", mfaMethod: "TOTP" },
  },
  { name: "staff without MFA", user: { role: "Admin" }, error: "MFA_REQUIRED" },
  {
    name: "Admin with email MFA",
    user: { role: "Admin", mfaMethod: "EMAIL" },
    error: "MFA_REQUIRED",
  },
  {
    name: "Support with email MFA",
    user: { role: "Support", mfaMethod: "EMAIL" },
  },
  {
    name: "MFA enrolment",
    user: { role: "Admin" },
    metadata: [AllowWithoutMfa()],
  },
  {
    name: "wrong account type",
    metadata: [AccountType("TALENT")],
    error: "ACCOUNT_TYPE_REQUIRED",
  },
  {
    name: "locked company seat",
    user: { companySeatLocked: true },
    metadata: [AccountType("COMPANY")],
    error: "COMPANY_SEAT_LOCKED",
  },
  {
    name: "company owner required",
    user: { companyRole: "MEMBER" },
    metadata: [CompanyOwner()],
    error: "COMPANY_OWNER_REQUIRED",
  },
  {
    name: "unverified company",
    user: { companyVerified: false },
    metadata: [AccountType("COMPANY"), RequireVerifiedCompany()],
    error: "COMPANY_NOT_VERIFIED",
  },
  {
    name: "incomplete onboarding",
    user: { onboardingStep: "ROLE" },
    metadata: [
      AccountType("COMPANY"),
      RequireVerifiedCompany(),
      RequireOnboarded(),
    ],
    error: "ONBOARDING_INCOMPLETE",
  },
  {
    name: "verified and onboarded company",
    metadata: [
      AccountType("COMPANY"),
      RequireVerifiedCompany(),
      RequireOnboarded(),
    ],
  },
  {
    name: "permission denied",
    user: { role: "Support", mfaMethod: "EMAIL" },
    metadata: [Permission("reports.resolve")],
    error: "FORBIDDEN",
  },
  {
    name: "permission granted",
    user: {
      role: "Support",
      mfaMethod: "EMAIL",
      permissions: ["reports.resolve"],
    },
    metadata: [Permission("reports.resolve")],
  },
];

test.each(cases)(
  "$name",
  async ({ user, metadata = [], maintenance = false, error }) => {
    const mfa = jest.replaceProperty(envConfig, "STAFF_MFA_REQUIRED", true);
    class Route {}
    for (const decorator of metadata) decorator(Route);
    const context = {
      getType: () => "http",
      getHandler: () => Route,
      getClass: () => Route,
      switchToHttp: () => ({
        getRequest: () => ({
          user: {
            role: "member",
            status: "ACTIVE",
            accountType: "COMPANY",
            onboardingStep: "DONE",
            companyVerified: true,
            companyRole: "OWNER",
            permissions: [],
            mfaMethod: null,
            ...user,
          },
        }),
      }),
    } as unknown as ExecutionContext;
    const guard = new AccessGuard(
      new Reflector(),
      {
        isEnabled: jest.fn().mockResolvedValue(maintenance),
      } as unknown as FeatureFlagsService,
      {
        get: jest.fn().mockResolvedValue({ superAdminMfaRequired: true }),
      } as unknown as SecurityPolicyService,
      {} as RedisService,
    );
    try {
      const result = guard.canActivate(context);
      if (error) await expect(result).rejects.toMatchObject({ code: error });
      else await expect(result).resolves.toBe(true);
    } finally {
      mfa.restore();
    }
  },
);
