import { Controller, Delete, Get, HttpCode, Put } from "@nestjs/common";
import { z } from "zod";
import { type AuthUser } from "../../common/auth/auth-user";
import { AccountType } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZParam,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { cursorQuery, uuid } from "../../common/dto/common.dto";
import { type FeedQuery, feedQuery } from "../listings/dto/listings.dto";
import { FeedService, type SavedQuery } from "./feed.service";

const savedQuerySchema = z.object(cursorQuery).strict();

@Controller("api/v1")
export class FeedController {
  constructor(private readonly feed: FeedService) {}

  @AccountType("TALENT")
  @RateLimit("search")
  @ApiDoc({
    summary: "Unified opportunity feed (Brand collabs and Casting calls)",
    tags: ["feed"],
  })
  @Get("feed/all")
  async all(
    @CurrentUser() user: AuthUser,
    @ZQuery(feedQuery) query: FeedQuery,
  ) {
    return { success: true, data: await this.feed.list(user, "ALL", query) };
  }

  @AccountType("TALENT")
  @RateLimit("search")
  @ApiDoc({
    summary: "Summary counts for talent home (new matches and top match %)",
    tags: ["feed"],
  })
  @Get("feed/summary")
  async summary(@CurrentUser() user: AuthUser) {
    return { success: true, data: await this.feed.summary(user) };
  }

  @AccountType("TALENT")
  @RateLimit("search")
  @ApiDoc({
    summary: "Saved / bookmarked opportunities for talent",
    tags: ["feed"],
  })
  @Get("feed/saved")
  async saved(
    @CurrentUser() user: AuthUser,
    @ZQuery(savedQuerySchema) query: SavedQuery,
  ) {
    return { success: true, data: await this.feed.saved(user, query) };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({ summary: "Bookmark an opportunity", tags: ["feed"] })
  @Put("feed/saved/:listingId")
  async save(
    @CurrentUser() user: AuthUser,
    @ZParam("listingId", uuid) listingId: string,
  ) {
    return {
      success: true,
      data: await this.feed.saveListing(user, listingId),
    };
  }

  @AccountType("TALENT")
  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({ summary: "Remove an opportunity bookmark", tags: ["feed"] })
  @Delete("feed/saved/:listingId")
  async unsave(
    @CurrentUser() user: AuthUser,
    @ZParam("listingId", uuid) listingId: string,
  ) {
    return {
      success: true,
      data: await this.feed.unsaveListing(user, listingId),
    };
  }

  @AccountType("TALENT")
  @RateLimit("search")
  @ApiDoc({
    summary: "Brand collab feed (ranked, filterable, keyset paged)",
    tags: ["feed"],
  })
  @Get("feed/collabs")
  async collabs(
    @CurrentUser() user: AuthUser,
    @ZQuery(feedQuery) query: FeedQuery,
  ) {
    return { success: true, data: await this.feed.list(user, "COLLAB", query) };
  }

  @AccountType("TALENT")
  @RateLimit("search")
  @ApiDoc({
    summary: "Casting call feed (minors see child roles only)",
    tags: ["feed"],
  })
  @Get("feed/casting")
  async casting(
    @CurrentUser() user: AuthUser,
    @ZQuery(feedQuery) query: FeedQuery,
  ) {
    return {
      success: true,
      data: await this.feed.list(user, "CASTING", query),
    };
  }

  @ApiDoc({
    summary: "Listing detail with disclosures, company badge and myApplication",
    tags: ["feed"],
  })
  @Get("listings/:id")
  async detail(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    return { success: true, data: await this.feed.detail(user, id) };
  }
}
