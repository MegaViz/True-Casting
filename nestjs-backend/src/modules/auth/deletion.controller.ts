/**
 * POST /api/v1/me/deletion: schedules account deletion after re-confirming
 * the member's identity (SMS code for phone accounts, password for email
 * accounts, Google for Google-only accounts). With 2FA on the member re-authenticates
 * first (POST /auth/reauth) and sends no factor: `deletionFactor` is `REAUTH`.
 */
import { Controller, HttpCode, Post } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import { AllowSuspended } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import { ApiDoc, ZBody } from "../../common/decorators/validation.decorators";
import { DomainError } from "../../core/errors/domain-error";
import { RedisService } from "../../core/redis/redis.service";
import { comparePassword } from "../../shared/utils/password.util";
import { AccountsService } from "../accounts/accounts.service";
import { type DeletionDto, deletionSchema } from "../accounts/dto/accounts.dto";
import { AuthService } from "./auth.service";
import { GoogleAuthService } from "./google/google-auth.service";
import { mfaMethodOf } from "./mfa/mfa.rules";
import { isReauthFresh } from "./reauth/reauth.keys";
import { OtpService } from "./otp/otp.service";

@Controller("api/v1/me/deletion")
export class DeletionController {
  constructor(
    private readonly auth: AuthService,
    private readonly otp: OtpService,
    private readonly redis: RedisService,
    private readonly accounts: AccountsService,
    private readonly google: GoogleAuthService,
  ) {}

  @RequireTrustedOrigin()
  @RateLimit("tokenRedeem", "memberWrite")
  @AllowSuspended()
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Request deletion (7-day grace; re-confirm with otpCode, password or googleIdToken; with 2FA, re-authenticate first)",
    tags: ["account"],
  })
  @Post()
  async request(
    @CurrentUser() user: AuthUser,
    @ZBody(deletionSchema) body: DeletionDto,
  ) {
    const member = await this.auth.memberById(user.id);
    if (mfaMethodOf(member)) {
      if (!(await isReauthFresh(this.redis, user)))
        throw new DomainError("REAUTH_REQUIRED");
    } else if (member.phoneE164) {
      if (!body.otpCode) throw new DomainError("OTP_INVALID");
      await this.otp.checkCode(member.phoneE164, body.otpCode);
    } else if (member.passwordHash) {
      if (
        !body.password ||
        !(await comparePassword(body.password, member.passwordHash))
      ) {
        throw new DomainError("FORBIDDEN", undefined, "Password is incorrect");
      }
    } else {
      if (!body.googleIdToken) throw new DomainError("GOOGLE_TOKEN_INVALID");
      await this.google.confirm(member.id, body.googleIdToken);
    }
    return { success: true, data: await this.accounts.requestDeletion(user) };
  }
}
