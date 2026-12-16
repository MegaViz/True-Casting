/** GET /api/v1/talent-search and shortlist CRUD (companies). */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
} from "@nestjs/common";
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
import { csv, cursorQuery, uuid } from "../../common/dto/common.dto";
import {
  type TalentSearchFilters,
  TalentSearchService,
} from "../talent/talent-search.service";
import { CompanySearchService } from "./company-search.service";
import { ShortlistsService } from "./shortlists.service";

const int = (min: number, max: number) =>
  z.coerce.number().int().min(min).max(max);
const flag = z.enum(["true", "false"]).transform((v) => v === "true");

const searchQuery = z
  .object({
    categories: csv().optional(),
    city: int(1, 1e9).optional(),
    languages: csv().optional(),
    gender: z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
    ageMin: int(1, 100).optional(),
    ageMax: int(1, 100).optional(),
    heightMin: int(50, 250).optional(),
    heightMax: int(50, 250).optional(),
    bodyType: z.string().trim().max(48).optional(),
    screenAge: int(1, 100).optional(),
    platform: z.enum(["INSTAGRAM", "YOUTUBE", "FACEBOOK"]).optional(),
    followersMin: int(0, 1e10).optional(),
    followersMax: int(0, 1e10).optional(),
    niche: z.string().trim().max(48).optional(),
    rateMin: int(0, 1e13).optional(),
    rateMax: int(0, 1e13).optional(),
    kycApproved: flag.optional(),
    hasShowreel: flag.optional(),
    engagementMin: z.coerce.number().min(0).max(100).optional(),
    willingToTravel: flag.optional(),
    verifiedStats: flag.optional(),
    screenAgeMin: int(1, 100).optional(),
    screenAgeMax: int(1, 100).optional(),
    listingId: z.uuid().optional(),
    q: z.string().trim().min(2).max(80).optional(),
    sort: z.enum(["relevance", "followers", "recent"]).default("relevance"),
    ...cursorQuery,
  })
  .strict();

const companySearchQuery = z
  .object({ q: z.string().trim().min(2).max(80) })
  .strict();

const nameSchema = z
  .object({ name: z.string().trim().min(1).max(80) })
  .strict();
const itemSchema = z
  .object({
    note: z.string().trim().max(500).optional(),
    listingId: z.uuid().optional(),
  })
  .strict();

@AccountType("COMPANY")
@Controller("api/v1")
export class TalentSearchController {
  constructor(
    private readonly search: TalentSearchService,
    private readonly shortlists: ShortlistsService,
    private readonly companies: CompanySearchService,
  ) {}

  @RateLimit("search")
  @ApiDoc({
    summary:
      "Search talent (visible profiles; minors for verified companies only)",
    tags: ["talent-search"],
  })
  @Get("talent-search")
  async find(
    @CurrentUser() user: AuthUser,
    @ZQuery(searchQuery) query: TalentSearchFilters,
  ) {
    return { success: true, data: await this.search.search(user, query) };
  }

  @RateLimit("search")
  @ApiDoc({
    summary: "Header search: talent, own listings and own applications",
    tags: ["talent-search"],
  })
  @Get("company/search")
  async companySearch(
    @CurrentUser() user: AuthUser,
    @ZQuery(companySearchQuery) query: { q: string },
  ) {
    return {
      success: true,
      data: await this.companies.search(user, query.q),
    };
  }

  @Get("shortlists")
  async list(@CurrentUser() user: AuthUser) {
    return { success: true, data: { items: await this.shortlists.list(user) } };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(201)
  @Post("shortlists")
  async create(
    @CurrentUser() user: AuthUser,
    @ZBody(nameSchema) body: { name: string },
  ) {
    return {
      success: true,
      data: await this.shortlists.create(user, body.name),
    };
  }

  @Get("shortlists/:id")
  async get(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.shortlists.get(user, id) };
  }

  @RateLimit("companyExport")
  @ApiDoc({
    summary: "Shortlist as CSV (plan perk; no contact details)",
    tags: ["talent-search"],
  })
  @Get("shortlists/:id/export")
  async exportList(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
  ) {
    return { success: true, data: await this.shortlists.export(user, id) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @Patch("shortlists/:id")
  async rename(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(nameSchema) body: { name: string },
  ) {
    return {
      success: true,
      data: await this.shortlists.rename(user, id, body.name),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Delete("shortlists/:id")
  async remove(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    await this.shortlists.remove(user, id);
    return { success: true, message: "Shortlist deleted" };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @Put("shortlists/:id/items/:talentId")
  async addItem(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZParam("talentId", uuid) talentId: string,
    @ZBody(itemSchema) body: { note?: string; listingId?: string },
  ) {
    return {
      success: true,
      data: await this.shortlists.addItem(user, id, talentId, body),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @Delete("shortlists/:id/items/:talentId")
  async removeItem(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZParam("talentId", uuid) talentId: string,
  ) {
    await this.shortlists.removeItem(user, id, talentId);
    return { success: true, message: "Removed from shortlist" };
  }
}
