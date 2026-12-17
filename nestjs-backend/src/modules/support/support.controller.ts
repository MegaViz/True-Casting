/** Support chat: /support (members, also while suspended) and /admin/support (staff). */
import { Controller, Get, HttpCode, Post, Req } from "@nestjs/common";
import type { z } from "zod";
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
import { uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import type { HttpRequest } from "../../common/http/http-adapter";
import {
  type InboxQuery,
  inboxQuery,
  messagesQuery,
  type OpenDto,
  openSchema,
  type SupportMessagesQuery,
  type SupportSendDto,
  sendSchema,
  threadsQuery,
} from "./dto/support.dto";
import { SupportService } from "./support.service";

@AllowSuspended()
@Controller("api/v1/support/threads")
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @ApiDoc({ summary: "My conversations with support", tags: ["support"] })
  @Get()
  async threads(
    @CurrentUser() user: AuthUser,
    @ZQuery(threadsQuery) query: z.infer<typeof threadsQuery>,
  ) {
    return {
      success: true,
      data: await this.support.threads(user, query.cursor, query.limit),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("supportOpen")
  @HttpCode(201)
  @ApiDoc({
    summary: "Open a conversation; APPEAL only while suspended",
    tags: ["support"],
  })
  @Post()
  async open(@CurrentUser() user: AuthUser, @ZBody(openSchema) body: OpenDto) {
    return { success: true, data: await this.support.open(user, body) };
  }

  @RateLimit("memberWrite")
  @Get("team/summary")
  async team(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.support.team(user) };
  }

  @Get(":id")
  async thread(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.support.thread(user, id) };
  }

  @Get(":id/messages")
  async messages(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZQuery(messagesQuery) query: SupportMessagesQuery,
  ) {
    return {
      success: true,
      data: await this.support.messages(user, id, query),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("supportSend")
  @HttpCode(201)
  @Post(":id/messages")
  async send(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(sendSchema) body: SupportSendDto,
  ) {
    return { success: true, data: await this.support.send(user, id, body) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post(":id/read")
  async read(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.support.markRead(user, id) };
  }
}

@Roles("Admin", "Support")
@Permission("support.manage")
@Controller("api/v1/admin/support/threads")
export class SupportAdminController {
  constructor(private readonly support: SupportService) {}

  @RateLimit("adminWrite")
  @Get("team/:memberId/messages")
  async teamHistory(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("memberId", uuid) memberId: string,
    @ZQuery(messagesQuery) query: SupportMessagesQuery,
  ) {
    return {
      success: true,
      data: await this.support.teamHistory(
        auditActor(user, req),
        memberId,
        query,
      ),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @Post("team/:memberId/messages")
  async teamSend(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("memberId", uuid) memberId: string,
    @ZBody(sendSchema) body: SupportSendDto,
  ) {
    return {
      success: true,
      data: await this.support.reply(
        auditActor(user, req),
        memberId,
        body,
        true,
      ),
    };
  }

  @ApiDoc({ summary: "Support inbox, priority first", tags: ["admin"] })
  @Get()
  async inbox(
    @CurrentUser() user: AuthUser,
    @ZQuery(inboxQuery) query: InboxQuery,
  ) {
    return { success: true, data: await this.support.inbox(user, query) };
  }

  @ApiDoc({
    summary: "Conversation with a member summary (audited)",
    tags: ["admin"],
  })
  @Get(":id")
  async view(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZQuery(messagesQuery) query: SupportMessagesQuery,
  ) {
    return {
      success: true,
      data: await this.support.staffView(auditActor(user, req), id, query),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @Post(":id/messages")
  async reply(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
    @ZBody(sendSchema) body: SupportSendDto,
  ) {
    return {
      success: true,
      data: await this.support.reply(auditActor(user, req), id, body),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @ApiDoc({ summary: "Take the conversation", tags: ["admin"] })
  @Post(":id/assign")
  async assign(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.support.assign(auditActor(user, req), id),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post(":id/resolve")
  async resolve(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.support.resolve(auditActor(user, req), id),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post(":id/reopen")
  async reopen(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.support.reopen(auditActor(user, req), id),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Post(":id/read")
  async read(@ZParam("id", uuid) id: string) {
    return { success: true, data: await this.support.staffRead(id) };
  }
}
