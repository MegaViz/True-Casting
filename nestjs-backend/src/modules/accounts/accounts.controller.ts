/** /api/v1/me: account summary, onboarding, devices, consents, export, deletion cancel. */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import { AllowSuspended } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZParam,
} from "../../common/decorators/validation.decorators";
import { clientIp, type HttpRequest } from "../../common/http/http-adapter";
import { AccountsService } from "./accounts.service";
import {
  type ConsentDto,
  consentSchema,
  type DeviceDto,
  deviceIdParam,
  deviceSchema,
  type PatchMeDto,
  patchMeSchema,
} from "./dto/accounts.dto";

@Controller("api/v1/me")
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @AllowSuspended()
  @ApiDoc({
    summary:
      "Member, profile summary, onboarding, feature flags, pending deletion",
    tags: ["account"],
  })
  @Get()
  async me(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.accounts.me(user) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({ summary: "Update names and locale", tags: ["account"] })
  @Patch()
  async patch(
    @CurrentUser() user: AuthUser,
    @ZBody(patchMeSchema) body: PatchMeDto,
  ) {
    return {
      success: true,
      data: { user: await this.accounts.patchMe(user, body) },
    };
  }

  @AllowSuspended()
  @ApiDoc({
    summary: "Next onboarding step, completed steps and missing fields",
    tags: ["account"],
  })
  @Get("onboarding")
  async onboarding(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.accounts.onboarding(user) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @AllowSuspended()
  @ApiDoc({
    summary:
      "Register or update this app install (push token stored for the future push adapter)",
    tags: ["account"],
  })
  @Put("devices/:deviceId")
  async device(
    @CurrentUser() user: AuthUser,
    @ZParam("deviceId", deviceIdParam) deviceId: string,
    @ZBody(deviceSchema) body: DeviceDto,
  ) {
    return {
      success: true,
      data: await this.accounts.upsertDevice(user, deviceId, body),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @AllowSuspended()
  @HttpCode(200)
  @Delete("devices/:deviceId")
  async removeDevice(
    @CurrentUser() user: AuthUser,
    @ZParam("deviceId", deviceIdParam) deviceId: string,
  ) {
    await this.accounts.removeDevice(user, deviceId);
    return { success: true, message: "Device removed" };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @AllowSuspended()
  @HttpCode(200)
  @ApiDoc({ summary: "Grant or revoke a consent version", tags: ["account"] })
  @Post("consents")
  async consent(
    @CurrentUser() user: AuthUser,
    @ZBody(consentSchema) body: ConsentDto,
    @Req() req: HttpRequest,
  ) {
    const items = await this.accounts.recordConsent(user, body, {
      ip: clientIp(req),
      userAgent: req.headers["user-agent"],
    });
    return { success: true, data: { items } };
  }

  @AllowSuspended()
  @ApiDoc({ summary: "Consent history", tags: ["account"] })
  @Get("consents")
  async consents(@CurrentUser() user: AuthUser) {
    return {
      success: true,
      data: { items: await this.accounts.consentHistory(user) },
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("export")
  @AllowSuspended()
  @HttpCode(202)
  @ApiDoc({
    summary: "Build a data export (JSON + media links) and email a 7-day link",
    tags: ["account"],
  })
  @Post("export")
  async export(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.accounts.requestExport(user) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @AllowSuspended()
  @HttpCode(200)
  @ApiDoc({
    summary: "Cancel a scheduled deletion during the grace period",
    tags: ["account"],
  })
  @Delete("deletion")
  async cancelDeletion(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.accounts.cancelDeletion(user) };
  }
}
