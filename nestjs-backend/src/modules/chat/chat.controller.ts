/** REST side of chat: unlock, threads, history, REST send fallback, read, terms, post links. */
import { Controller, Get, HttpCode, Post } from "@nestjs/common";
import type { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import { AccountType } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  Idempotent,
  ZBody,
  ZParam,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { uuid } from "../../common/dto/common.dto";
import { ChatService } from "./chat.service";
import {
  type AgreedTermsDto,
  agreedTermsSchema,
  type MessagesQuery,
  messagesQuery,
  postLinkSchema,
  readSchema,
  type AnySendDto,
  anySendSchema,
  threadsQuery,
  type UnlockDto,
  unlockQuoteQuery,
  unlockSchema,
} from "./dto/chat.dto";

@Controller("api/v1")
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("unlock")
  @Idempotent()
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Unlock a chat with a talent for a listing (1 credit; free if it already exists)",
    tags: ["chat"],
  })
  @Post("chat/unlock")
  async unlock(
    @CurrentUser() user: AuthUser,
    @ZBody(unlockSchema) body: UnlockDto,
  ) {
    return { success: true, data: await this.chat.unlock(user, body) };
  }

  @AccountType("COMPANY")
  @RateLimit("search")
  @ApiDoc({
    summary: "Credits a conversation costs (applicant or direct outreach)",
    tags: ["chat"],
  })
  @Get("chat/unlock-quote")
  async unlockQuote(
    @CurrentUser() user: AuthUser,
    @ZQuery(unlockQuoteQuery) query: { listingId: string; talentId: string },
  ) {
    return { success: true, data: await this.chat.unlockQuote(user, query) };
  }

  @AccountType("COMPANY")
  @ApiDoc({
    summary: "Shortlisted applicants the company has not messaged yet",
    tags: ["chat"],
  })
  @Get("chat/leads")
  async leads(@CurrentUser() user: AuthUser) {
    return { success: true, data: { items: await this.chat.leads(user) } };
  }

  @ApiDoc({ summary: "My conversations with unread counts", tags: ["chat"] })
  @Get("chat/threads")
  async threads(
    @CurrentUser() user: AuthUser,
    @ZQuery(threadsQuery) query: z.infer<typeof threadsQuery>,
  ) {
    return {
      success: true,
      data: await this.chat.threads(user, query.cursor, query.limit),
    };
  }

  @Get("chat/threads/:id")
  async thread(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.chat.thread(user, id) };
  }

  @ApiDoc({
    summary: "History (before= for older, after= to resync after reconnect)",
    tags: ["chat"],
  })
  @Get("chat/threads/:id/messages")
  async messages(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZQuery(messagesQuery) query: MessagesQuery,
  ) {
    return { success: true, data: await this.chat.messages(user, id, query) };
  }

  @RequireTrustedOrigin()
  @Idempotent()
  @HttpCode(201)
  @ApiDoc({
    summary: "REST fallback of the socket message.send event",
    tags: ["chat"],
  })
  @Post("chat/threads/:id/messages")
  async send(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(anySendSchema) body: AnySendDto,
  ) {
    return { success: true, data: await this.chat.send(user, id, body) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("chat/threads/:id/read")
  async read(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(readSchema) body: { lastReadMessageId: number },
  ) {
    return {
      success: true,
      data: await this.chat.markRead(user, id, body.lastReadMessageId),
    };
  }

  @Get("chat/threads/:id/agreed-terms")
  async terms(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: { items: await this.chat.terms(user, id) } };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({
    summary: "Propose agreed terms (a new version supersedes the previous one)",
    tags: ["chat"],
  })
  @Post("chat/threads/:id/agreed-terms")
  async propose(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(agreedTermsSchema) body: AgreedTermsDto,
  ) {
    return {
      success: true,
      data: await this.chat.proposeTerms(user, id, body),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("agreed-terms/:id/confirm")
  async confirm(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.chat.confirmTerms(user, id) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({
    summary:
      "Share the published post (selected talent; Instagram, YouTube, Facebook only)",
    tags: ["chat"],
  })
  @Post("chat/threads/:id/post-link")
  async postLink(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(postLinkSchema) body: { url: string },
  ) {
    return {
      success: true,
      data: await this.chat.postLink(user, id, body.url),
    };
  }
}
