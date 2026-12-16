/** /api/v1/admin: two-factor policy, 2FA resets and the sign-in trail. Super Admin only. */
import { Controller, Get, HttpCode, Post, Put, Req } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  Permission,
  RequireReauth,
} from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZParam,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { auditActor } from "../../common/http/audit-actor";
import { eventContext, type HttpRequest } from "../../common/http/http-adapter";
import {
  authEventsQuerySchema,
  mfaResetSchema,
  securityPolicySchema,
} from "../auth/dto/auth.dto";
import { AuthEventsService } from "../auth/events/auth-events.service";
import { AdminSecurityService } from "./admin-security.service";

@Roles("Admin")
@Controller("api/v1/admin")
export class AdminSecurityController {
  constructor(
    private readonly security: AdminSecurityService,
    private readonly events: AuthEventsService,
  ) {}

  @Permission("team.manage")
  @ApiDoc({ summary: "Two-factor policy for staff", tags: ["admin"] })
  @Get("security-policy")
  async policy() {
    return { success: true, data: await this.security.getPolicy() };
  }

  @Permission("team.manage")
  @RequireReauth()
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @ApiDoc({
    summary: "Require two-factor for Super Admins (the environment is a floor)",
    tags: ["admin"],
  })
  @Put("security-policy")
  async setPolicy(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(securityPolicySchema) body: { superAdminMfaRequired: boolean },
  ) {
    return {
      success: true,
      data: await this.security.setPolicy(
        auditActor(user, req),
        body,
        eventContext(req),
      ),
    };
  }

  @Permission("team.manage")
  @RequireReauth()
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Reset a staff member's two-factor (reason required; not your own)",
    tags: ["admin"],
  })
  @Post("team/:id/mfa-reset")
  async resetStaff(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", z.uuid()) id: string,
    @ZBody(mfaResetSchema) body: { reason: string },
  ) {
    return {
      success: true,
      data: await this.security.resetMfa(
        auditActor(user, req),
        id,
        body.reason,
        "staff",
        eventContext(req),
      ),
    };
  }

  @RequireReauth()
  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Reset a member's two-factor (reason required)",
    tags: ["admin"],
  })
  @Post("users/:id/mfa-reset")
  async resetMember(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", z.uuid()) id: string,
    @ZBody(mfaResetSchema) body: { reason: string },
  ) {
    return {
      success: true,
      data: await this.security.resetMfa(
        auditActor(user, req),
        id,
        body.reason,
        "member",
        eventContext(req),
      ),
    };
  }

  @Permission("audit.read")
  @ApiDoc({
    summary: "Sign-in and security events (newest first, keyset paged)",
    tags: ["admin"],
  })
  @Get("auth-events")
  async authEvents(
    @ZQuery(authEventsQuerySchema) query: z.infer<typeof authEventsQuerySchema>,
  ) {
    const { cursor, ...rest } = query;
    return {
      success: true,
      data: await this.events.list({
        ...rest,
        before: cursor ? BigInt(cursor) : undefined,
      }),
    };
  }
}
