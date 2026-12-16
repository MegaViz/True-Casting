import { Controller, Delete, Get, HttpCode, Post } from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  AccountType,
  CompanyOwner,
} from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZParam,
} from "../../common/decorators/validation.decorators";
import { uuid } from "../../common/dto/common.dto";
import { CompanyTeamService } from "./company-team.service";

const inviteSchema = z
  .object({
    email: z.string().trim().max(254).pipe(z.email()),
    name: z.string().trim().min(1).max(120),
  })
  .strict();

@AccountType("COMPANY")
@Controller("api/v1/company")
export class CompanyTeamController {
  constructor(private readonly teams: CompanyTeamService) {}

  @RateLimit("search")
  @ApiDoc({ summary: "Company team and seat usage", tags: ["company"] })
  @Get("team")
  async team(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.teams.team(user) };
  }

  @RateLimit("search")
  @ApiDoc({ summary: "Recent workspace activity", tags: ["company"] })
  @Get("activity")
  async activity(@CurrentUser() user: AuthUser) {
    return { success: true, data: { items: await this.teams.activity(user) } };
  }

  @CompanyOwner()
  @RequireTrustedOrigin()
  @RateLimit("companyInvite")
  @HttpCode(201)
  @ApiDoc({ summary: "Invite a teammate by email", tags: ["company"] })
  @Post("team/invites")
  async invite(
    @CurrentUser() user: AuthUser,
    @ZBody(inviteSchema) input: z.infer<typeof inviteSchema>,
  ) {
    return { success: true, data: await this.teams.invite(user, input) };
  }

  @CompanyOwner()
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({ summary: "Revoke an open team invitation", tags: ["company"] })
  @Delete("team/invites/:id")
  async revoke(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.teams.revoke(user, id) };
  }

  @CompanyOwner()
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Remove a teammate and revoke sessions",
    tags: ["company"],
  })
  @Delete("team/:memberId")
  async remove(
    @CurrentUser() user: AuthUser,
    @ZParam("memberId", uuid) memberId: string,
  ) {
    return { success: true, data: await this.teams.remove(user, memberId) };
  }
}
