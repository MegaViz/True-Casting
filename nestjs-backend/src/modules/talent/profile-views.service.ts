/** Distinct company viewers per talent profile and IST day. */
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../core/prisma/prisma.service";
import { RedisService } from "../../core/redis/redis.service";
import Logger from "../../shared/utils/logger.util";

const KEEP_SECONDS = 48 * 3600;
const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

const istDay = (daysAgo = 0) =>
  new Date(
    new Date(Date.now() + IST_MS - daysAgo * DAY_MS).toISOString().slice(0, 10),
  );

@Injectable()
export class ProfileViewsService {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** Best effort: a counting problem never fails the request. */
  async record(talentId: string, viewerMemberId: string): Promise<void> {
    try {
      const day = istDay(0).toISOString().slice(0, 10);
      const key = this.redis.key("profile_views", talentId, day);
      const added = await this.redis.cache.sadd(key, viewerMemberId);
      if (added === 0) return;
      await this.redis.cache.expire(key, KEEP_SECONDS);
      await this.db.$executeRaw`
        INSERT INTO profile_view_days (talent_id, day, views)
        VALUES (${talentId}::uuid, ${day}::date, 1)
        ON CONFLICT (talent_id, day) DO UPDATE SET views = profile_view_days.views + 1`;
    } catch (error) {
      Logger.warn("Profile view not counted", {
        talentId,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async stats(talentId: string) {
    const [row] = await this.db.$queryRaw<
      {
        views_7d: number;
        views_prev_7d: number;
        views_total: number;
      }[]
    >`
      SELECT
        COALESCE(SUM(CASE WHEN day > ${istDay(7)}::date THEN views ELSE 0 END), 0)::int AS views_7d,
        COALESCE(SUM(CASE WHEN day > ${istDay(14)}::date AND day <= ${istDay(7)}::date THEN views ELSE 0 END), 0)::int AS views_prev_7d,
        COALESCE(SUM(views), 0)::int AS views_total
      FROM profile_view_days
      WHERE talent_id = ${talentId}::uuid`;
    return {
      profileViews7d: row?.views_7d ?? 0,
      profileViewsPrev7d: row?.views_prev_7d ?? 0,
      profileViewsTotal: row?.views_total ?? 0,
    };
  }
}
