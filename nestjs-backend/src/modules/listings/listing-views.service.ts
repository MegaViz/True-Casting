/** Distinct talent views per listing and IST day. */
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../core/prisma/prisma.service";
import { RedisService } from "../../core/redis/redis.service";
import Logger from "../../shared/utils/logger.util";

const KEEP_SECONDS = 48 * 3600;

@Injectable()
export class ListingViewsService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** Best effort: a counting problem never fails the request. */
  async record(listingId: string, memberId: string): Promise<void> {
    try {
      const day = new Date(Date.now() + 330 * 60_000)
        .toISOString()
        .slice(0, 10);
      const key = this.redis.key("views", listingId, day);
      const added = await this.redis.cache.sadd(key, memberId);
      if (added === 0) return;
      await this.redis.cache.expire(key, KEEP_SECONDS);
      await this.db.$executeRaw`
        INSERT INTO listing_view_days (listing_id, day, views)
        VALUES (${listingId}::uuid, ${day}::date, 1)
        ON CONFLICT (listing_id, day) DO UPDATE SET views = listing_view_days.views + 1`;
    } catch (error) {
      Logger.warn("Listing view not counted", {
        listingId,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
