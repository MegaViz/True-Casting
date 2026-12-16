/**
 * Read-through cache on redis-cache: `getOrSet` with a short stampede lock
 * (SET NX PX) and ±10% TTL jitter, plus tag sets for group invalidation.
 * Cache failures never fail the request: the loader result is returned.
 */
import { Injectable } from "@nestjs/common";
import Logger from "../../shared/utils/logger.util";
import { metrics } from "../observability/metrics";
import { RedisService } from "../redis/redis.service";

const LOCK_TTL_MS = 3_000;
const WAIT_STEP_MS = 50;

const jitter = (ttlSeconds: number): number =>
  Math.max(1, Math.round(ttlSeconds * (0.9 + Math.random() * 0.2)));

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const replacer = (_key: string, value: unknown) =>
  typeof value === "bigint" ? value.toString() : value;

@Injectable()
export class CacheService {
  constructor(private readonly redis: RedisService) {}

  async get<T>(key: string): Promise<T | undefined> {
    try {
      const raw = await this.redis.cache.get(this.redis.key(key));
      metrics.cacheRequests.inc({ result: raw === null ? "miss" : "hit" });
      return raw === null ? undefined : (JSON.parse(raw) as T);
    } catch (error) {
      metrics.cacheRequests.inc({ result: "error" });
      Logger.warn("Cache read failed", {
        key,
        message: (error as Error).message,
      });
      return undefined;
    }
  }

  async set(
    key: string,
    value: unknown,
    ttlSeconds: number,
    tags: string[] = [],
  ): Promise<void> {
    try {
      const fullKey = this.redis.key(key);
      const pipeline = this.redis.cache
        .multi()
        .set(
          fullKey,
          JSON.stringify(value, replacer),
          "EX",
          jitter(ttlSeconds),
        );
      for (const tag of tags) {
        const tagKey = this.redis.key("tag", tag);
        pipeline
          .sadd(tagKey, fullKey)
          .expire(tagKey, Math.max(ttlSeconds * 2, 3_600));
      }
      await pipeline.exec();
    } catch (error) {
      Logger.warn("Cache write failed", {
        key,
        message: (error as Error).message,
      });
    }
  }

  /** One MGET round trip; a failed read yields misses (the caller loads from the database). */
  async getMany<T>(keys: string[]): Promise<(T | undefined)[]> {
    if (keys.length === 0) return [];
    try {
      const raw = await this.redis.cache.mget(
        ...keys.map((key) => this.redis.key(key)),
      );
      return raw.map((value) => {
        metrics.cacheRequests.inc({ result: value === null ? "miss" : "hit" });
        return value === null ? undefined : (JSON.parse(value) as T);
      });
    } catch (error) {
      metrics.cacheRequests.inc({ result: "error" }, keys.length);
      Logger.warn("Cache multi-read failed", {
        message: (error as Error).message,
      });
      return keys.map(() => undefined);
    }
  }

  /** Pipelined `SET … EX` for many keys (one round trip), optionally registered under tags. */
  async setMany(
    entries: { key: string; value: unknown; tags?: string[] }[],
    ttlSeconds: number,
  ): Promise<void> {
    if (entries.length === 0) return;
    try {
      const pipeline = this.redis.cache.multi();
      for (const { key, value, tags = [] } of entries) {
        const fullKey = this.redis.key(key);
        pipeline.set(
          fullKey,
          JSON.stringify(value, replacer),
          "EX",
          jitter(ttlSeconds),
        );
        for (const tag of tags) {
          const tagKey = this.redis.key("tag", tag);
          pipeline
            .sadd(tagKey, fullKey)
            .expire(tagKey, Math.max(ttlSeconds * 2, 3_600));
        }
      }
      await pipeline.exec();
    } catch (error) {
      Logger.warn("Cache multi-write failed", {
        message: (error as Error).message,
      });
    }
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    try {
      await this.redis.cache.del(...keys.map((key) => this.redis.key(key)));
    } catch (error) {
      Logger.warn("Cache delete failed", { message: (error as Error).message });
    }
  }

  /** Deletes every key registered under the tag (e.g. all catalog locales). */
  async delByTag(tag: string): Promise<void> {
    try {
      const tagKey = this.redis.key("tag", tag);
      const members = await this.redis.cache.smembers(tagKey);
      if (members.length > 0) await this.redis.cache.del(...members);
      await this.redis.cache.del(tagKey);
    } catch (error) {
      Logger.warn("Cache tag delete failed", {
        tag,
        message: (error as Error).message,
      });
    }
  }

  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>,
    tags: string[] = [],
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== undefined) return cached;

    const lockKey = this.redis.key("lock", key);
    let locked = false;
    try {
      locked =
        (await this.redis.cache.set(lockKey, "1", "PX", LOCK_TTL_MS, "NX")) ===
        "OK";
    } catch {
      // Redis unavailable: fall through to the loader.
      return loader();
    }

    if (!locked) {
      // Another request is loading: wait briefly for its result.
      for (let waited = 0; waited < LOCK_TTL_MS; waited += WAIT_STEP_MS) {
        await sleep(WAIT_STEP_MS);
        const value = await this.get<T>(key);
        if (value !== undefined) return value;
      }
      return loader();
    }

    try {
      const value = await loader();
      if (value !== undefined) await this.set(key, value, ttlSeconds, tags);
      return value;
    } finally {
      await this.redis.cache.del(lockKey).catch(() => undefined);
    }
  }
}
