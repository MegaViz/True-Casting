/** Reports and blocks for members, plus the staff report-review API. */
import { Controller, Delete, Get, HttpCode, Post, Req } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  AllowSuspended,
  Permission,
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
import { cursorQuery, uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import type { HttpRequest } from "../../common/http/http-adapter";
import { BlocksService } from "../blocks/blocks.service";
import { ReportsService } from "../reports/reports.service";
import {
  type AdminReportsQuery,
  adminReportsQuery,
  assignSchema,
  blockSchema,
  type CreateReportDto,
  createReportSchema,
  type ResolveDto,
  resolveSchema,
} from "./dto/safety.dto";
import { SafetyService } from "./safety.service";

@Controller("api/v1")
export class SafetyController {
  constructor(
    private readonly safety: SafetyService,
    private readonly reports: ReportsService,
    private readonly blocks: BlocksService,
  ) {}

  @RequireTrustedOrigin()
  @RateLimit("report")
  @AllowSuspended()
  @HttpCode(201)
  @ApiDoc({
    summary:
      "Report a member, listing, message or thread (one open report per target)",
    tags: ["safety"],
  })
  @Post("reports")
  async report(
    @CurrentUser() user: AuthUser,
    @ZBody(createReportSchema) body: CreateReportDto,
  ) {
    return { success: true, data: await this.safety.report(user, body) };
  }

  @AllowSuspended()
  @Get("reports/mine")
  async mine(
    @CurrentUser() user: AuthUser,
    @ZQuery(z.object(cursorQuery).strict()) query: {
      cursor?: string;
      limit: number;
    },
  ) {
    return {
      success: true,
      data: await this.reports.mine(user.id, query.cursor, query.limit),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @AllowSuspended()
  @HttpCode(201)
  @ApiDoc({
    summary: "Block a member (hides them everywhere and closes shared chats)",
    tags: ["safety"],
  })
  @Post("blocks")
  async block(
    @CurrentUser() user: AuthUser,
    @ZBody(blockSchema) body: { memberId: string },
  ) {
    return {
      success: true,
      data: await this.safety.block(user, body.memberId),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @AllowSuspended()
  @HttpCode(200)
  @Delete("blocks/:memberId")
  async unblock(
    @CurrentUser() user: AuthUser,
    @ZParam("memberId", uuid) memberId: string,
  ) {
    await this.blocks.unblock(user.id, memberId);
    return { success: true, message: "Unblocked" };
  }

  @AllowSuspended()
  @Get("blocks")
  async list(@CurrentUser() user: AuthUser) {
    return { success: true, data: { items: await this.blocks.list(user.id) } };
  }
}

@Roles("Admin", "Support")
@Permission("reports.resolve")
@Controller("api/v1/admin/reports")
export class SafetyAdminController {
  constructor(private readonly safety: SafetyService) {}

  @ApiDoc({
    summary: "Report queue (priority, then oldest first)",
    tags: ["admin"],
  })
  @Get()
  async list(@ZQuery(adminReportsQuery) query: AdminReportsQuery) {
    return { success: true, data: await this.safety.adminList(query) };
  }

  @ApiDoc({
    summary: "Report with target and decrypted chat context (access audited)",
    tags: ["admin"],
  })
  @Get(":id")
  async detail(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.safety.adminDetail(auditActor(user, req), id),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post(":id/assign")
  async assign(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(assignSchema) body: { assigneeId?: string },
  ) {
    return {
      success: true,
      data: await this.safety.assign(
        auditActor(user, req),
        id,
        body.assigneeId,
      ),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post(":id/start")
  async start(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.safety.start(auditActor(user, req), id),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Resolve: DISMISS, WARN, SUSPEND, BLOCK, REMOVE_LISTING or REMOVE_MESSAGE",
    tags: ["admin"],
  })
  @Post(":id/resolve")
  async resolve(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(resolveSchema) body: ResolveDto,
  ) {
    return {
      success: true,
      data: await this.safety.resolve(auditActor(user, req), id, body),
    };
  }
}
