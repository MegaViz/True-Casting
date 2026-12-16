/**
 * Account status and capability gate (runs after JwtAuthGuard and RolesGuard).
 *
 *  - maintenance flag: non-staff members get 503 MAINTENANCE
 *  - SUSPENDED: only @AllowSuspended() routes (read-only allow-list), else 403
 *  - BLOCKED: 403 ACCOUNT_BLOCKED; DELETED: 401
 *  - staff without MFA (when required): only @AllowWithoutMfa() routes
 *  - @AccountType / @RequireVerifiedCompany / @RequireOnboarded / @Permission
 */
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AccountType } from "@prisma/client";
import { envConfig } from "../../config/env.validation";
import { FeatureFlagsService } from "../../core/config/feature-flags.service";
import { SecurityPolicyService } from "../../core/config/security-policy.service";
import { RedisService } from "../../core/redis/redis.service";
import { isReauthFresh } from "../../modules/auth/reauth/reauth.keys";
import { staffMfaState } from "../../modules/auth/mfa/mfa.rules";
import { DomainError } from "../../core/errors/domain-error";
import { type AuthUser, isStaff } from "../auth/auth-user";
import { hasPermission, type Permission } from "../auth/permissions";
import {
  ACCOUNT_TYPE_KEY,
  ALLOW_SUSPENDED_KEY,
  ALLOW_WITHOUT_MFA_KEY,
  COMPANY_OWNER_KEY,
  ONBOARDED_KEY,
  PERMISSION_KEY,
  REQUIRE_REAUTH_KEY,
  VERIFIED_COMPANY_KEY,
} from "../decorators/access.decorators";
import type { HttpRequest } from "../http/http-adapter";

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly flags: FeatureFlagsService,
    private readonly policy: SecurityPolicyService,
    private readonly redis: RedisService,
  ) {}

  private meta<T>(key: string, context: ExecutionContext): T | undefined {
    return this.reflector.getAllAndOverride<T>(key, [
      context.getHandler(),
      context.getClass(),
    ]);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;
    const user = context.switchToHttp().getRequest<HttpRequest>().user;
    if (!user) return true; // public route

    this.checkStatus(user, context);
    if (isStaff(user)) {
      await this.checkStaffMfa(user, context);
    } else if (await this.flags.isEnabled("maintenance")) {
      throw new DomainError("MAINTENANCE");
    }
    this.checkCapabilities(user, context);
    if (
      this.meta<boolean>(REQUIRE_REAUTH_KEY, context) &&
      !(await isReauthFresh(this.redis, user))
    )
      throw new DomainError("REAUTH_REQUIRED");
    return true;
  }

  private checkStatus(user: AuthUser, context: ExecutionContext): void {
    if (user.status === "DELETED") throw new DomainError("ACCOUNT_DELETED");
    if (user.status === "BLOCKED") {
      throw new DomainError("ACCOUNT_BLOCKED", { reason: user.statusReason });
    }
    if (
      user.status === "SUSPENDED" &&
      !this.meta<boolean>(ALLOW_SUSPENDED_KEY, context)
    ) {
      throw new DomainError("ACCOUNT_SUSPENDED", { reason: user.statusReason });
    }
  }

  private async checkStaffMfa(
    user: AuthUser,
    context: ExecutionContext,
  ): Promise<void> {
    if (this.meta<boolean>(ALLOW_WITHOUT_MFA_KEY, context)) return;
    const state = staffMfaState(
      user,
      await this.policy.get(),
      envConfig.STAFF_MFA_REQUIRED,
    );
    if (state === "enrol") throw new DomainError("MFA_REQUIRED");
  }

  private checkCapabilities(user: AuthUser, context: ExecutionContext): void {
    const accountType = this.meta<AccountType>(ACCOUNT_TYPE_KEY, context);
    if (accountType && user.accountType !== accountType) {
      throw new DomainError("ACCOUNT_TYPE_REQUIRED", { required: accountType });
    }
    if (accountType === "COMPANY" && user.companySeatLocked) {
      throw new DomainError("COMPANY_SEAT_LOCKED");
    }
    if (
      this.meta<boolean>(COMPANY_OWNER_KEY, context) &&
      user.companyRole !== "OWNER"
    ) {
      throw new DomainError("COMPANY_OWNER_REQUIRED");
    }
    if (
      this.meta<boolean>(VERIFIED_COMPANY_KEY, context) &&
      !user.companyVerified
    ) {
      throw new DomainError("COMPANY_NOT_VERIFIED");
    }
    if (
      this.meta<boolean>(ONBOARDED_KEY, context) &&
      user.onboardingStep !== "DONE"
    ) {
      throw new DomainError("ONBOARDING_INCOMPLETE", {
        step: user.onboardingStep,
      });
    }
    const permission = this.meta<Permission>(PERMISSION_KEY, context);
    if (permission && !hasPermission(user, permission)) {
      throw new DomainError("FORBIDDEN");
    }
  }
}
