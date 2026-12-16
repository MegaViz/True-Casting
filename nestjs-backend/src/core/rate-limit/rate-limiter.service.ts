/**
 * Atomic GCRA (generic cell rate algorithm) in a Redis Lua script, shared by
 * every api process. A window of W ms with limit L has emission interval
 * T = W / L and tolerance W; the stored value is the theoretical arrival time.
 */
import { Injectable } from "@nestjs/common";
import Logger from "../../shared/utils/logger.util";
import { metrics } from "../observability/metrics";
import { RedisService } from "../redis/redis.service";
import { RATE_LIMIT_POLICIES, type RateLimitPolicyName } from "./policies";

const GCRA_BATCH_LUA = `
local now = tonumber(ARGV[1])
local n = #KEYS
local new_tats = {}
local min_rem = nil
local min_lim = 0
local max_reset = 0
for i = 1, n do
  local base = (i - 1) * 3 + 2
  local interval = tonumber(ARGV[base])
  local tolerance = tonumber(ARGV[base + 1])
  local limit = tonumber(ARGV[base + 2])
  local tat = tonumber(redis.call('GET', KEYS[i]) or '0')
  if tat < now then tat = now end
  local new_tat = tat + interval
  if new_tat - tolerance > now then
    return {0, 0, math.ceil(new_tat - tolerance - now), math.ceil(tat - now), limit, i}
  end
  new_tats[i] = new_tat
  local rem = math.floor((tolerance - (new_tat - now)) / interval)
  if rem < 0 then rem = 0 end
  local reset_ms = math.ceil(new_tat - now)
  if reset_ms > max_reset then max_reset = reset_ms end
  if min_rem == nil or rem < min_rem then
    min_rem = rem
    min_lim = limit
  end
end
for i = 1, n do
  local ttl = math.ceil(new_tats[i] - now) + 1
  if ttl < 1 then ttl = 1 end
  redis.call('SET', KEYS[i], tostring(new_tats[i]), 'PX', ttl)
end
return {1, min_rem or 0, 0, max_reset, min_lim, 0}
`;

/** In-process GCRA state: key → theoretical arrival time (ms). */
const LOCAL_MAX_KEYS = 50_000;

/**
 * Same GCRA as the Lua script, per process. Used only for fail-closed policies
 * while Redis is unreachable, so sign-in keeps working with per-instance limits
 * (decision Q-R2). Returns [allowed, remaining, retryAfterMs, resetMs].
 */
export function localGcra(
  store: Map<string, number>,
  key: string,
  now: number,
  interval: number,
  tolerance: number,
): [number, number, number, number] {
  let tat = Math.max(store.get(key) ?? 0, now);
  const newTat = tat + interval;
  if (newTat - tolerance > now)
    return [0, 0, Math.ceil(newTat - tolerance - now), Math.ceil(tat - now)];
  if (store.size >= LOCAL_MAX_KEYS) {
    for (const [k, value] of store) if (value <= now) store.delete(k);
    // shortcut: still full means an attack on many keys; dropping all state only loosens limits briefly.
    if (store.size >= LOCAL_MAX_KEYS) store.clear();
  }
  store.delete(key);
  store.set(key, newTat);
  tat = newTat;
  return [
    1,
    Math.floor((tolerance - (tat - now)) / interval),
    0,
    Math.ceil(tat - now),
  ];
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** ms until the window fully resets */
  resetMs: number;
  /** ms until the next request would be allowed (0 when allowed) */
  retryAfterMs: number;
  policy: RateLimitPolicyName;
}

type RedisWithGcra = RedisService["cache"] & {
  gcraBatch(
    numKeys: number,
    ...keysAndArgs: (string | number)[]
  ): Promise<[number, number, number, number, number, number]>;
};

@Injectable()
export class RateLimiterService {
  private readonly client: RedisWithGcra;
  private readonly local = new Map<string, number>();

  constructor(private readonly redis: RedisService) {
    redis.cache.defineCommand("gcraBatch", { lua: GCRA_BATCH_LUA });
    this.client = redis.cache as RedisWithGcra;
  }

  /**
   * Consumes one unit from every window of the policy in a single Redis EVALSHA.
   */
  async consume(
    name: RateLimitPolicyName,
    key: string,
  ): Promise<RateLimitResult> {
    return this.consumeMany([{ name, key }]);
  }

  /**
   * Consumes one unit from every window across all given (policy, key) pairs
   * in a single Redis EVALSHA round trip (plan B2).
   */
  async consumeMany(
    items: readonly { name: RateLimitPolicyName; key: string }[],
  ): Promise<RateLimitResult> {
    const entries: {
      policyName: RateLimitPolicyName;
      failClosed: boolean;
      redisKey: string;
      localKey: string;
      interval: number;
      windowMs: number;
      limit: number;
    }[] = [];
    for (const item of items) {
      const policy = RATE_LIMIT_POLICIES[item.name];
      for (const [index, window] of policy.windows.entries()) {
        entries.push({
          policyName: item.name,
          failClosed: Boolean(policy.failClosed),
          redisKey: this.redis.key("rl", item.name, index, item.key),
          localKey: `${item.name}:${index}:${item.key}`,
          interval: window.windowMs / window.limit,
          windowMs: window.windowMs,
          limit: window.limit,
        });
      }
    }
    if (entries.length === 0) {
      return {
        allowed: true,
        limit: 0,
        remaining: 0,
        resetMs: 0,
        retryAfterMs: 0,
        policy: items[0]?.name ?? "global",
      };
    }

    const now = Date.now();
    try {
      const args: (string | number)[] = [now];
      for (const entry of entries) {
        args.push(entry.interval, entry.windowMs, entry.limit);
      }
      const [allowed, remaining, retryAfterMs, resetMs, limit, failedIndex] =
        await this.client.gcraBatch(
          entries.length,
          ...entries.map((entry) => entry.redisKey),
          ...args,
        );
      if (allowed !== 1) {
        const policyName =
          entries[Math.max(0, failedIndex - 1)]?.policyName ??
          entries[0].policyName;
        metrics.rateLimited.inc({ policy: policyName });
        return {
          allowed: false,
          limit,
          remaining: 0,
          resetMs,
          retryAfterMs,
          policy: policyName,
        };
      }
      return {
        allowed: true,
        limit,
        remaining: Math.max(0, remaining),
        resetMs,
        retryAfterMs: 0,
        policy: entries[0].policyName,
      };
    } catch (error) {
      return this.consumeManyFallback(entries, now, error as Error);
    }
  }

  private consumeManyFallback(
    entries: readonly {
      policyName: RateLimitPolicyName;
      failClosed: boolean;
      localKey: string;
      interval: number;
      windowMs: number;
      limit: number;
    }[],
    now: number,
    error: Error,
  ): RateLimitResult {
    const seenFallback = new Set<RateLimitPolicyName>();
    let tightest: RateLimitResult | undefined;
    for (const entry of entries) {
      if (!seenFallback.has(entry.policyName)) {
        seenFallback.add(entry.policyName);
        metrics.rateLimitFallback.inc({ policy: entry.policyName });
        Logger.warn("Rate limiter unavailable, using fallback", {
          policy: entry.policyName,
          message: error.message,
        });
      }
      if (!entry.failClosed) continue;
      const [allowed, remaining, retryAfterMs, resetMs] = localGcra(
        this.local,
        entry.localKey,
        now,
        entry.interval,
        entry.windowMs,
      );
      const current: RateLimitResult = {
        allowed: allowed === 1,
        limit: entry.limit,
        remaining: Math.max(0, remaining),
        resetMs,
        retryAfterMs,
        policy: entry.policyName,
      };
      if (!current.allowed) {
        metrics.rateLimited.inc({ policy: entry.policyName });
        return current;
      }
      if (!tightest || current.remaining < tightest.remaining) {
        tightest = current;
      }
    }
    return (
      tightest ?? {
        allowed: true,
        limit: 0,
        remaining: 0,
        resetMs: 0,
        retryAfterMs: 0,
        policy: entries[0].policyName,
      }
    );
  }

  /** Clears a custom-key policy (e.g. after a successful OTP verification). */
  async reset(name: RateLimitPolicyName, key: string): Promise<void> {
    const policy = RATE_LIMIT_POLICIES[name];
    await this.redis.cache
      .del(
        ...policy.windows.map((_w, index) =>
          this.redis.key("rl", name, index, key),
        ),
      )
      .catch(() => undefined);
  }
}
