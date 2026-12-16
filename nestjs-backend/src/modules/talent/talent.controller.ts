/** Talent profile (own) and the company view of a talent profile. */
import { Controller, Delete, Get, HttpCode, Post, Put } from "@nestjs/common";
import type { SocialPlatform, TalentMediaSlot } from "@prisma/client";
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
import { uuid } from "../../common/dto/common.dto";
import {
  attachMediaSchema,
  availabilitySchema,
  type BasicDto,
  basicSchema,
  type CastingDto,
  type CreatorDto,
  castingSchema,
  categoriesSchema,
  creatorSchema,
  interestsSchema,
  type LinkDto,
  linkSchema,
  platformParam,
  positionParam,
  type RatesDto,
  ratesSchema,
  type SocialDto,
  slotParam,
  socialSchema,
  viewQuery,
} from "./dto/talent.dto";
import { handleBodySchema } from "../handles/handles.dto";
import { SocialConnectService } from "./social-connect.service";
import { TalentService } from "./talent.service";

@Controller("api/v1/talent")
export class TalentController {
  constructor(
    private readonly talent: TalentService,
    private readonly socialConnect: SocialConnectService,
  ) {}

  @AccountType("TALENT")
  @ApiDoc({
    summary: "Own talent profile with onboarding status",
    tags: ["talent"],
  })
  @Get("me")
  async me(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.talent.getMe(user) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({
    summary:
      "Basic details; a DOB under 18 requires guardian details and hides the profile until consent",
    tags: ["talent"],
  })
  @Put("me/basic")
  async basic(
    @CurrentUser() user: AuthUser,
    @ZBody(basicSchema) body: BasicDto,
  ) {
    return { success: true, data: await this.talent.updateBasic(user, body) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({
    summary:
      "Change the public @handle (once per 30 days; the old handle redirects)",
    tags: ["talent"],
  })
  @Put("me/handle")
  async handle(
    @CurrentUser() user: AuthUser,
    @ZBody(handleBodySchema) body: { handle: string },
  ) {
    return {
      success: true,
      data: await this.talent.updateHandle(user, body.handle),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @Put("me/categories")
  async categories(
    @CurrentUser() user: AuthUser,
    @ZBody(categoriesSchema) body: { categoryCodes: string[] },
  ) {
    return {
      success: true,
      data: await this.talent.updateCategories(user, body.categoryCodes),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @Put("me/interests")
  async interests(
    @CurrentUser() user: AuthUser,
    @ZBody(interestsSchema) body: { interestCodes: string[] },
  ) {
    return {
      success: true,
      data: await this.talent.updateInterests(user, body.interestCodes),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({ summary: "Creator tab: niches and rate card", tags: ["talent"] })
  @Put("me/creator")
  async creator(
    @CurrentUser() user: AuthUser,
    @ZBody(creatorSchema) body: CreatorDto,
  ) {
    return { success: true, data: await this.talent.updateCreator(user, body) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({
    summary: "Self-reported social account (badge: self_reported)",
    tags: ["talent"],
  })
  @Put("me/social/:platform")
  async social(
    @CurrentUser() user: AuthUser,
    @ZParam("platform", platformParam) platform: SocialPlatform,
    @ZBody(socialSchema) body: SocialDto,
  ) {
    return {
      success: true,
      data: await this.talent.upsertSocial(user, platform, body),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @Delete("me/social/:platform")
  async deleteSocial(
    @CurrentUser() user: AuthUser,
    @ZParam("platform", platformParam) platform: SocialPlatform,
  ) {
    return {
      success: true,
      data: await this.socialConnect.disconnect(user, platform),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Start connecting a social account; returns the platform's URL",
    tags: ["talent"],
  })
  @Post("me/social/:platform/connect")
  async connectSocial(
    @CurrentUser() user: AuthUser,
    @ZParam("platform", platformParam) platform: SocialPlatform,
  ) {
    return {
      success: true,
      data: await this.socialConnect.connect(user, platform),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({
    summary:
      "Casting tab: height, body type, screen age, scene comfort, skills, day rate",
    tags: ["talent"],
  })
  @Put("me/casting")
  async casting(
    @CurrentUser() user: AuthUser,
    @ZBody(castingSchema) body: CastingDto,
  ) {
    return { success: true, data: await this.talent.updateCasting(user, body) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({
    summary:
      "Attach a READY media asset to a slot (3 casting photos, 2 reels, 1 showreel, 6 portfolio)",
    tags: ["talent"],
  })
  @Put("me/media/:slot/:position")
  async attach(
    @CurrentUser() user: AuthUser,
    @ZParam("slot", slotParam) slot: TalentMediaSlot,
    @ZParam("position", positionParam) position: number,
    @ZBody(attachMediaSchema) body: { mediaId: string },
  ) {
    return {
      success: true,
      data: await this.talent.attachMedia(user, slot, position, body.mediaId),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @Delete("me/media/:slot/:position")
  async detach(
    @CurrentUser() user: AuthUser,
    @ZParam("slot", slotParam) slot: TalentMediaSlot,
    @ZParam("position", positionParam) position: number,
  ) {
    return {
      success: true,
      data: await this.talent.detachMedia(user, slot, position),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @Put("me/rates")
  async rates(
    @CurrentUser() user: AuthUser,
    @ZBody(ratesSchema) body: RatesDto,
  ) {
    return { success: true, data: await this.talent.updateRates(user, body) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @ApiDoc({ summary: "Open to opportunities switch", tags: ["talent"] })
  @Put("me/availability")
  async availability(
    @CurrentUser() user: AuthUser,
    @ZBody(availabilitySchema) body: { openToOpportunities: boolean },
  ) {
    return {
      success: true,
      data: await this.talent.updateAvailability(
        user,
        body.openToOpportunities,
      ),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @ApiDoc({ summary: "Add a portfolio or past-brand link", tags: ["talent"] })
  @Post("me/links")
  async addLink(
    @CurrentUser() user: AuthUser,
    @ZBody(linkSchema) body: LinkDto,
  ) {
    return { success: true, data: await this.talent.addLink(user, body) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Delete("me/links/:id")
  async removeLink(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    await this.talent.removeLink(user, id);
    return { success: true, message: "Link removed" };
  }

  @AccountType("TALENT")
  @ApiDoc({
    summary: "Own profile view counts (7d, prev 7d, total)",
    tags: ["talent"],
  })
  @Get("me/stats")
  async stats(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.talent.getStats(user) };
  }

  @AccountType("TALENT")
  @ApiDoc({
    summary: "Rate benchmarks for the talent's categories and follower tier",
    tags: ["talent"],
  })
  @Get("me/rate-suggestions")
  async rateSuggestions(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.talent.rateSuggestions(user) };
  }

  @AccountType("COMPANY")
  @RateLimit("search")
  @ApiDoc({
    summary:
      "Talent profile for companies (no contact details; minors for verified companies only)",
    tags: ["talent"],
  })
  @Get(":id")
  async view(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZQuery(viewQuery) query: { listingId?: string },
  ) {
    return {
      success: true,
      data: await this.talent.profileForCompany(user, id, query.listingId),
    };
  }
}
