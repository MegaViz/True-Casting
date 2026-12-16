/** Applications (talent and company sides), negotiations, audition viewing. */
import { Controller, Get, HttpCode, Post } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import {
  AccountType,
  RequireOnboarded,
} from "../../common/decorators/access.decorators";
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
import { ApplicationsService } from "./applications.service";
import {
  type ApplicantsQuery,
  type ApplyDto,
  applicantsQuery,
  applySchema,
  declineSchema,
  type MineApplicationsQuery,
  mineQuery,
  negotiationSchema,
} from "./dto/applications.dto";

@Controller("api/v1")
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @AccountType("TALENT")
  @RequireOnboarded()
  @RequireTrustedOrigin()
  @RateLimit("apply")
  @Idempotent()
  @HttpCode(201)
  @ApiDoc({
    summary:
      "Apply (Idempotency-Key required); disclosures and audition rules enforced",
    tags: ["applications"],
  })
  @Post("applications")
  async apply(
    @CurrentUser() user: AuthUser,
    @ZBody(applySchema) body: ApplyDto,
  ) {
    return { success: true, data: await this.applications.apply(user, body) };
  }

  @AccountType("TALENT")
  @Get("applications/mine")
  async mine(
    @CurrentUser() user: AuthUser,
    @ZQuery(mineQuery) query: MineApplicationsQuery,
  ) {
    return { success: true, data: await this.applications.mine(user, query) };
  }

  @ApiDoc({
    summary: "Application detail (talent owner or company owner view)",
    tags: ["applications"],
  })
  @Get("applications/:id")
  async view(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.applications.view(user, id) };
  }

  @Get("applications/:id/timeline")
  async timeline(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: { items: await this.applications.timeline(user, id) },
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("applications/:id/withdraw")
  async withdraw(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return { success: true, data: await this.applications.withdraw(user, id) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({
    summary: "Ask the company for a different rate (one pending at a time)",
    tags: ["applications"],
  })
  @Post("applications/:id/negotiations")
  async negotiate(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(negotiationSchema) body: { requestedPaise: number; reason?: string },
  ) {
    return {
      success: true,
      data: await this.applications.requestNegotiation(
        user,
        id,
        body.requestedPaise,
        body.reason,
      ),
    };
  }

  // ------------------------------------------------------------------ company

  @AccountType("COMPANY")
  @ApiDoc({
    summary: "Applicants with counts per status",
    tags: ["applications"],
  })
  @Get("listings/:id/applicants")
  async applicants(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZQuery(applicantsQuery) query: ApplicantsQuery,
  ) {
    return {
      success: true,
      data: await this.applications.applicants(user, id, query),
    };
  }

  @AccountType("COMPANY")
  @RateLimit("companyExport")
  @ApiDoc({
    summary: "Applicants as CSV (plan perk; no contact details)",
    tags: ["applications"],
  })
  @Get("listings/:id/applicants/export")
  async exportApplicants(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.applications.exportApplicants(user, id),
    };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(202)
  @Post("listings/:id/applicants/decline-remaining")
  async declineRemaining(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.applications.declineRemaining(user, id),
    };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("applications/:id/shortlist")
  async shortlist(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return { success: true, data: await this.applications.shortlist(user, id) };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("applications/:id/decline")
  async decline(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(declineSchema) body: { reason?: string },
  ) {
    return {
      success: true,
      data: await this.applications.decline(user, id, body.reason),
    };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary:
      "Select (paid work requires the talent's approved KYC: 409 KYC_REQUIRED)",
    tags: ["applications"],
  })
  @Post("applications/:id/select")
  async select(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.applications.select(user, id) };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("applications/:id/complete")
  async complete(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return { success: true, data: await this.applications.complete(user, id) };
  }

  @AccountType("COMPANY")
  @ApiDoc({
    summary:
      "Audition video URL; the first view marks it VIEWED and notifies the talent",
    tags: ["applications"],
  })
  @Get("applications/:id/audition")
  async audition(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.applications.auditionForCompany(user, id),
    };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("negotiations/:id/accept")
  async accept(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return {
      success: true,
      data: await this.applications.decideNegotiation(user, id, "ACCEPTED"),
    };
  }

  @AccountType("COMPANY")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Post("negotiations/:id/decline")
  async declineNegotiation(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return {
      success: true,
      data: await this.applications.decideNegotiation(user, id, "DECLINED"),
    };
  }
}
