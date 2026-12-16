/**
 * Managing two-factor authentication, re-authentication and the account email
 * (context/plans/auth-security.md 4.8). Mounted on /api/auth and /api/v1/auth.
 *
 * Every mutation is behind `@RequireReauth()` (403 REAUTH_REQUIRED, never a 401,
 * so clients do not refresh and resend, T1). Responses are `no-store`.
 */
import { Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { AuthUser } from "../../../common/auth/auth-user";
import {
  AllowSuspended,
  AllowWithoutMfa,
  RequireReauth,
} from "../../../common/decorators/access.decorators";
import { CurrentUser } from "../../../common/decorators/current-user.decorator";
import { RateLimit } from "../../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
} from "../../../common/decorators/validation.decorators";
import { auditActor } from "../../../common/http/audit-actor";
import {
  eventContext,
  type HttpReply,
  type HttpRequest,
} from "../../../common/http/http-adapter";
import {
  emailChangeConfirmSchema,
  emailChangeSchema,
  type ReauthDto,
  reauthSchema,
  totpConfirmSchema,
} from "../dto/auth.dto";
import { EmailChangeService } from "../email-change/email-change.service";
import { SecurityService } from "./security.service";

@Controller(["api/auth", "api/v1/auth"])
export class SecurityController {
  constructor(
    private readonly security: SecurityService,
    private readonly emailChange: EmailChangeService,
  ) {}

  private noStore(reply: HttpReply) {
    reply.header("cache-control", "no-store");
  }

  @AllowSuspended()
  @AllowWithoutMfa()
  @ApiDoc({ summary: "Two-factor state and sign-in security", tags: ["auth"] })
  @Get("security")
  async overview(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    this.noStore(reply);
    return { success: true, data: await this.security.overview(user) };
  }

  @RequireTrustedOrigin()
  @RateLimit("reauth")
  @AllowSuspended()
  @AllowWithoutMfa()
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Prove it is you: a primary factor (and the second factor when 2FA is on)",
    tags: ["auth"],
  })
  @Post("reauth")
  async reauth(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
    @ZBody(reauthSchema) body: ReauthDto,
  ) {
    this.noStore(reply);
    return {
      success: true,
      data: await this.security.reauth(user, body, eventContext(req)),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("reauth")
  @AllowSuspended()
  @AllowWithoutMfa()
  @HttpCode(200)
  @ApiDoc({ summary: "Email the re-authentication code", tags: ["auth"] })
  @Post("reauth/email-code")
  async reauthEmailCode(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    this.noStore(reply);
    return {
      success: true,
      data: await this.security.sendReauthEmailCode(user),
    };
  }

  // ------------------------------------------------------------------ authenticator app

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("mfaManage")
  @AllowWithoutMfa()
  @HttpCode(200)
  @ApiDoc({
    summary: "Start authenticator enrolment (first time, new device or switch)",
    tags: ["auth"],
  })
  @Post("mfa/totp/setup")
  async totpSetup(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    this.noStore(reply);
    return { success: true, data: await this.security.startTotpSetup(user) };
  }

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("mfaManage")
  @AllowWithoutMfa()
  @HttpCode(200)
  @ApiDoc({
    summary: "Confirm authenticator enrolment; returns recovery codes once",
    tags: ["auth"],
  })
  @Post("mfa/totp/confirm")
  async totpConfirm(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
    @ZBody(totpConfirmSchema) body: { code: string },
  ) {
    this.noStore(reply);
    return {
      success: true,
      data: await this.security.confirmSetup(
        user,
        "TOTP",
        body.code,
        eventContext(req),
      ),
    };
  }

  // ------------------------------------------------------------------ email code

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("mfaManage")
  @AllowWithoutMfa()
  @HttpCode(200)
  @ApiDoc({
    summary: "Start email-code enrolment (a code goes to the account email)",
    tags: ["auth"],
  })
  @Post("mfa/email/setup")
  async emailSetup(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    this.noStore(reply);
    return { success: true, data: await this.security.startEmailSetup(user) };
  }

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("mfaManage")
  @AllowWithoutMfa()
  @HttpCode(200)
  @ApiDoc({
    summary: "Confirm email-code enrolment; returns recovery codes once",
    tags: ["auth"],
  })
  @Post("mfa/email/confirm")
  async emailConfirm(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
    @ZBody(totpConfirmSchema) body: { code: string },
  ) {
    this.noStore(reply);
    return {
      success: true,
      data: await this.security.confirmSetup(
        user,
        "EMAIL",
        body.code,
        eventContext(req),
      ),
    };
  }

  // ------------------------------------------------------------------ manage

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("mfaManage")
  @HttpCode(200)
  @ApiDoc({ summary: "Replace all recovery codes", tags: ["auth"] })
  @Post("mfa/recovery-codes")
  async recoveryCodes(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    this.noStore(reply);
    return {
      success: true,
      data: await this.security.newRecoveryCodes(user, eventContext(req)),
    };
  }

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("mfaManage")
  @HttpCode(200)
  @ApiDoc({
    summary: "Turn two-factor authentication off (refused when mandatory)",
    tags: ["auth"],
  })
  @Post("mfa/disable")
  async disable(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    this.noStore(reply);
    return {
      success: true,
      data: await this.security.disable(user, eventContext(req)),
    };
  }

  // ------------------------------------------------------------------ account email

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("emailChange")
  @HttpCode(200)
  @ApiDoc({
    summary: "Add or change the account email (code goes to the new address)",
    tags: ["auth"],
  })
  @Post("email/change")
  async startEmailChange(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
    @ZBody(emailChangeSchema) body: { newEmail: string },
  ) {
    this.noStore(reply);
    return {
      success: true,
      data: await this.emailChange.start(
        user,
        body.newEmail.trim().toLowerCase(),
        eventContext(req),
      ),
    };
  }

  @RequireTrustedOrigin()
  @RequireReauth()
  @RateLimit("emailChange")
  @HttpCode(200)
  @ApiDoc({ summary: "Confirm the new account email", tags: ["auth"] })
  @Post("email/confirm")
  async confirmEmailChange(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
    @ZBody(emailChangeConfirmSchema) body: { code: string },
  ) {
    this.noStore(reply);
    return {
      success: true,
      data: await this.emailChange.confirm(
        user,
        body.code,
        eventContext(req),
        user.role === "member" ? undefined : auditActor(user, req),
      ),
    };
  }
}
