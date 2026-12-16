/**
 * Listing worker handlers:
 *  - match.fanout (listing.published): matching talent in pages of 1,000 get
 *    a `listing.match` notification, at most 3 per talent per day
 *  - listings.autoclose: stop accepting after apply_by
 *  - featured.expire: clear expired featured placements
 */
import { Injectable, type OnModuleInit } from "@nestjs/common";
import { JobRegistry } from "../../core/queue/job-registry";
import { QueueService } from "../../core/queue/queue.service";
import { RedisService } from "../../core/redis/redis.service";
import { DEEP_LINKS, notify } from "../notifications/notification-types";
import { TalentService } from "../talent/talent.service";
import { ListingsService } from "./listings.service";

const PAGE = 1_000;
const DAILY_MATCH_CAP = 3;
const NOTIFY_BATCH = 100;

@Injectable()
export class ListingsProcessor implements OnModuleInit {
  constructor(
    private readonly listings: ListingsService,
    private readonly talent: TalentService,
    private readonly queues: QueueService,
    private readonly redis: RedisService,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.register("match.fanout", (data) =>
      this.fanOut(String(data.listingId)),
    );
    this.registry.register("listings.autoclose", async () => {
      await this.listings.stopPastApplyBy();
    });
    this.registry.register("featured.expire", async () => {
      await this.listings.expireFeatured();
    });
  }

  /**
   * Daily cap per talent, counted in Redis (IST calendar day): one pipeline of
   * INCR + EXPIRE for the whole page. Returns the members still under the cap.
   */
  private async underCap(memberIds: string[]): Promise<string[]> {
    if (memberIds.length === 0) return [];
    const day = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    const pipeline = this.redis.cache.pipeline();
    for (const memberId of memberIds) {
      const key = this.redis.key("match", memberId, day);
      pipeline.incr(key).expire(key, 2 * 86_400);
    }
    const results = (await pipeline.exec()) ?? [];
    return memberIds.filter((_id, index) => {
      const [error, count] = results[index * 2] ?? [null, 0];
      return !error && Number(count) <= DAILY_MATCH_CAP;
    });
  }

  async fanOut(listingId: string): Promise<number> {
    const listing = await this.listings.load(listingId);
    if (listing.status !== "LIVE") return 0;
    let after: string | null = null;
    let sent = 0;
    for (;;) {
      const page = await this.talent.matchingMembers(
        {
          categoryCodes: listing.categoryCodes,
          languageCodes: listing.languageCodes,
          cityIds: listing.cityIds,
          isRemote: listing.isRemote,
        },
        after,
        PAGE,
      );
      const eligible = await this.underCap(page.map((match) => match.memberId));
      const jobs = [];
      for (let i = 0; i < eligible.length; i += NOTIFY_BATCH) {
        const chunk = eligible.slice(i, i + NOTIFY_BATCH);
        jobs.push({
          name: "notify.dispatchMany" as const,
          data: {
            items: chunk.map((memberId) => ({
              intent: notify(
                memberId,
                "listing.match",
                { listingTitle: listing.title },
                DEEP_LINKS.listing(listing.id),
              ),
              dedupeKey: `match:${listingId}:${memberId}`,
            })),
          },
          // Deterministic per first member: a retried page enqueues the same jobs.
          options: { jobId: `match:${listingId}:${chunk[0]}` },
        });
      }
      await this.queues.addBulk(jobs);
      sent += eligible.length;
      if (page.length < PAGE) return sent;
      after = page[page.length - 1]?.id ?? null;
    }
  }
}
