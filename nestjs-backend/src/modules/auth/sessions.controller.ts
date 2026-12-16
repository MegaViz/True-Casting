/** Device sessions: GET /api/v1/me/sessions, DELETE /api/v1/me/sessions/:family. */
import { Controller, Delete, Get, HttpCode } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  AllowSuspended,
  AllowWithoutMfa,
} from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import { ApiDoc, ZParam } from "../../common/decorators/validation.decorators";
import { AuthService } from "./auth.service";
import { sessionFamilyParam } from "./dto/auth.dto";

@Controller("api/v1/me/sessions")
export class SessionsController {
  constructor(private readonly auth: AuthService) {}

  @AllowSuspended()
  @AllowWithoutMfa()
  @ApiDoc({ summary: "Signed-in devices", tags: ["account"] })
  @Get()
  async list(@CurrentUser() user: AuthUser) {
    return {
      success: true,
      data: { items: await this.auth.listSessions(user.id, user.sid) },
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @AllowSuspended()
  @AllowWithoutMfa()
  @HttpCode(200)
  @ApiDoc({ summary: "Sign one device out", tags: ["account"] })
  @Delete(":family")
  async revoke(
    @CurrentUser() user: AuthUser,
    @ZParam("family", sessionFamilyParam) family: string,
  ) {
    await this.auth.revokeSession(user.id, family);
    return { success: true, message: "Device signed out" };
  }
}
