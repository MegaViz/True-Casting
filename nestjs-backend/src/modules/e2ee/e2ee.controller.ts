/** E2EE device registry, key packages, group commits and handshake inbox (ADR 0008). */
import { Controller, Delete, Get, HttpCode, Post, Put } from "@nestjs/common";
import type { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZParam,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { uuid } from "../../common/dto/common.dto";
import { metrics } from "../../core/observability/metrics";
import {
  ackSchema,
  backupSchema,
  type ClaimDto,
  claimSchema,
  type CommitDto,
  commitSchema,
  deviceIdParam,
  type InboxQuery,
  inboxQuery,
  keyPackagesSchema,
  type RegisterDeviceDto,
  registerDeviceSchema,
  telemetrySchema,
} from "./dto/e2ee.dto";
import { E2eeService } from "./e2ee.service";

@Controller("api/v1/e2ee")
export class E2eeController {
  constructor(private readonly e2ee: E2eeService) {}

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({
    summary: "Register (or rotate) this device's E2EE credential",
    tags: ["e2ee"],
  })
  @Put("devices/:deviceId")
  async register(
    @CurrentUser() user: AuthUser,
    @ZParam("deviceId", deviceIdParam) deviceId: string,
    @ZBody(registerDeviceSchema) body: RegisterDeviceDto,
  ) {
    return {
      success: true,
      data: await this.e2ee.register(user, deviceId, body),
    };
  }

  @ApiDoc({ summary: "My active E2EE devices", tags: ["e2ee"] })
  @Get("devices")
  async devices(@CurrentUser() user: AuthUser) {
    return { success: true, data: { items: await this.e2ee.listOwn(user) } };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({ summary: "Revoke one of my E2EE devices", tags: ["e2ee"] })
  @Delete("devices/:deviceId")
  async revoke(
    @CurrentUser() user: AuthUser,
    @ZParam("deviceId", deviceIdParam) deviceId: string,
  ) {
    return { success: true, data: await this.e2ee.revoke(user, deviceId) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({ summary: "Upload one-time key packages", tags: ["e2ee"] })
  @Post("devices/:deviceId/key-packages")
  async upload(
    @CurrentUser() user: AuthUser,
    @ZParam("deviceId", deviceIdParam) deviceId: string,
    @ZBody(keyPackagesSchema) body: z.infer<typeof keyPackagesSchema>,
  ) {
    return {
      success: true,
      data: await this.e2ee.uploadKeyPackages(user, deviceId, body.keyPackages),
    };
  }

  @Get("devices/:deviceId/key-packages/count")
  async count(
    @CurrentUser() user: AuthUser,
    @ZParam("deviceId", deviceIdParam) deviceId: string,
  ) {
    return {
      success: true,
      data: await this.e2ee.keyPackageCount(user, deviceId),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Claim one key package per device of a thread's participants",
    tags: ["e2ee"],
  })
  @Post("key-packages/claim")
  async claim(
    @CurrentUser() user: AuthUser,
    @ZBody(claimSchema) body: ClaimDto,
  ) {
    return { success: true, data: await this.e2ee.claim(user, body) };
  }

  @ApiDoc({
    summary: "Encryption state and participant devices of a thread",
    tags: ["e2ee"],
  })
  @Get("threads/:id/devices")
  async threadDevices(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return { success: true, data: await this.e2ee.threadDevices(user, id) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Submit an MLS commit for the thread's current epoch",
    tags: ["e2ee"],
  })
  @Post("threads/:id/commits")
  async commit(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(commitSchema) body: CommitDto,
  ) {
    return { success: true, data: await this.e2ee.commit(user, id, body) };
  }

  @ApiDoc({
    summary: "Welcomes and commits waiting for this device",
    tags: ["e2ee"],
  })
  @Get("inbox")
  async inbox(
    @CurrentUser() user: AuthUser,
    @ZQuery(inboxQuery) query: InboxQuery,
  ) {
    return { success: true, data: await this.e2ee.inbox(user, query) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("inbox/ack")
  async ack(
    @CurrentUser() user: AuthUser,
    @ZBody(ackSchema) body: z.infer<typeof ackSchema>,
  ) {
    return {
      success: true,
      data: await this.e2ee.ack(user, body.deviceId, body.upToId),
    };
  }

  @ApiDoc({
    summary: "My history backup (encrypted with my recovery key)",
    tags: ["e2ee"],
  })
  @Get("backup")
  async backup(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.e2ee.getBackup(user) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @Put("backup")
  async putBackup(
    @CurrentUser() user: AuthUser,
    @ZBody(backupSchema) body: z.infer<typeof backupSchema>,
  ) {
    return {
      success: true,
      data: await this.e2ee.putBackup(user, body.version, body.blob),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @Delete("backup")
  async deleteBackup(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.e2ee.deleteBackup(user) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(204)
  @ApiDoc({
    summary: "Report decrypt failures (coded reasons and counts only)",
    tags: ["e2ee"],
  })
  @Post("telemetry")
  telemetry(@ZBody(telemetrySchema) body: z.infer<typeof telemetrySchema>) {
    metrics.e2eeDecryptFailures.inc(
      { reason_code: body.reasonCode },
      body.count,
    );
  }
}
