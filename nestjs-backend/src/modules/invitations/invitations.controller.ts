/** Invite to opportunity: company sends, talent answers. */
import { Controller, Get, HttpCode, Post } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import { AccountType } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZParam,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { cursorQuery, uuid } from "../../common/dto/common.dto";
import { InvitationsService } from "./invitations.service";

const sendSchema = z
  .object({
    listingId: z.uuid(),
    talentId: z.uuid(),
    message: z.string().trim().max(500).optional(),
  })
  .strict();
const sentQuery = z
  .object({ listingId: z.uuid().optional(), ...cursorQuery })
  .strict();
const mineQuery = z.object(cursorQuery).strict();

@Controller("api/v1/invitations")
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("unlock")
  @HttpCode(201)
  @ApiDoc({
    summary: "Invite a talent to a live post (charged only when accepted)",
    tags: ["invitations"],
  })
  @Post()
  async send(
    @CurrentUser() user: AuthUser,
    @ZBody(sendSchema) body: z.infer<typeof sendSchema>,
  ) {
    return { success: true, data: await this.invitations.send(user, body) };
  }

  @AccountType("COMPANY")
  @Get("sent")
  async sent(
    @CurrentUser() user: AuthUser,
    @ZQuery(sentQuery) query: z.infer<typeof sentQuery>,
  ) {
    return { success: true, data: await this.invitations.sent(user, query) };
  }

  @AccountType("TALENT")
  @Get("mine")
  async mine(
    @CurrentUser() user: AuthUser,
    @ZQuery(mineQuery) query: z.infer<typeof mineQuery>,
  ) {
    return { success: true, data: await this.invitations.mine(user, query) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post(":id/accept")
  async accept(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.invitations.accept(user, id) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post(":id/decline")
  async decline(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.invitations.decline(user, id) };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post(":id/cancel")
  async cancel(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.invitations.cancel(user, id) };
  }
}
