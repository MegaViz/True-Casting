/**
 * Redis clients (docs/BACKEND_ARCHITECTURE.md §5.1):
 *  - cache: cache, session snapshots, rate limits, OTP state, presence
 *    (redis-cache, allkeys-lru, no persistence)
 *  - queue: BullMQ and idempotency keys (redis-queue, noeviction, AOF)
 *  - pub/sub: Socket.io adapter and cross-process broadcasts (cache instance)
 * Every key is namespaced `tc:{env}:`.
 */
import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import { Redis, type RedisOptions } from "ioredis";
import { envConfig } from "../../config/env.validation";
import { project } from "../../config/project";
import Logger from "../../shared/utils/logger.util";
import { metrics } from "../observability/metrics";
import { requestContext } from "../observability/request-context";

/** Cache commands give up after this long so a dead instance never stalls a request (callers fall back). */
export const CACHE_COMMAND_TIMEOUT_MS = 500;

/** Pub/sub and adapter connections must queue while reconnecting and never time out. */
const SUBSCRIBER_OPTIONS: Partial<RedisOptions> = {
  enableAutoPipelining: false,
  enableOfflineQueue: true,
  commandTimeout: undefined,
  maxRetriesPerRequest: null,
};

export const KEY_PREFIX = `${project.cachePrefix}:${envConfig.DEPLOY_ENV}:`;

/** Cross-process broadcast channels (published on the cache instance). */
export const CHANNELS = {
  sessionRevoked: `${KEY_PREFIX}session.revoked`,
  offensiveTermsChanged: `${KEY_PREFIX}offensive-terms.changed`,
  appConfigChanged: `${KEY_PREFIX}app-config.changed`,
} as const;

function attachErrorHandler(client: Redis, name: string): Redis {
  client.on("error", (error: Error) => {
    metrics.redisErrors.inc({ instance: name });
    Logger.warn(`Redis ${name} error`, { message: error.message });
  });
  return client;
}

function instrumentRedis(client: Redis): Redis {
  const origSend = client.sendCommand.bind(client) as (
    command: unknown,
    stream?: unknown,
  ) => unknown;
  client.sendCommand = ((command: unknown, stream?: unknown) => {
    if (!requestContext.get()) return origSend(command, stream);
    const start = performance.now();
    const res = origSend(command, stream);
    const promise = (command as { promise?: PromiseLike<unknown> } | null)
      ?.promise;
    if (promise && typeof promise.then === "function") {
      const record = () => {
        requestContext.addRedis(performance.now() - start);
      };
      promise.then(record, record);
    }
    return res;
  }) as typeof client.sendCommand;
  return client;
}

function connect(
  url: string,
  name: string,
  options: { queue?: boolean } = {},
): Redis {
  const client = new Redis(url, {
    connectionName: `${project.slug}-${envConfig.PROCESS_ROLE}-${name}`,
    lazyConnect: false,
    enableAutoPipelining: !options.queue,
    // BullMQ requires null so blocking commands are never aborted.
    maxRetriesPerRequest: options.queue ? null : 1,
    // Cache: fail fast while disconnected instead of queueing (every caller degrades).
    ...(options.queue
      ? {}
      : {
          enableOfflineQueue: false,
          commandTimeout: CACHE_COMMAND_TIMEOUT_MS,
        }),
    retryStrategy: (times) => Math.min(times * 200, 5_000),
  });
  const clientWithErrors = attachErrorHandler(client, name);
  return options.queue ? clientWithErrors : instrumentRedis(clientWithErrors);
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  readonly cache = connect(envConfig.REDIS_CACHE_URL, "cache");
  readonly queue = connect(envConfig.REDIS_QUEUE_URL, "queue", { queue: true });
  private pubClient?: Redis;
  private subClient?: Redis;

  /** Namespaced key: key("sess", sid) → "tc:production:sess:<sid>". */
  key(...parts: (string | number)[]): string {
    return KEY_PREFIX + parts.join(":");
  }

  get pub(): Redis {
    this.pubClient ??= this.subscriber();
    return this.pubClient;
  }

  get sub(): Redis {
    this.subClient ??= this.subscriber();
    return this.subClient;
  }

  /** A new cache-instance connection for SUBSCRIBE / long-lived publishing. */
  subscriber(): Redis {
    return attachErrorHandler(
      this.cache.duplicate(SUBSCRIBER_OPTIONS),
      "pubsub",
    );
  }

  /** Waits (bounded) for the cache connection at boot, so fail-fast commands do not fail on a cold start. */
  async onModuleInit(): Promise<void> {
    if (this.cache.status === "ready") return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 5_000);
      timer.unref?.();
      this.cache.once("ready", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  /** Waits (bounded) for the queue connection so producers/workers fail fast instead of hanging in ioredis's offline queue. */
  async waitForQueueReady(timeoutMs = 3_000): Promise<void> {
    if (
      !this.queue ||
      typeof this.queue.status !== "string" ||
      this.queue.status === "ready"
    ) {
      return;
    }
    await new Promise<void>((resolve, reject) => {
      const onReady = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.queue.off("ready", onReady);
        reject(new Error("Queue Redis is unavailable"));
      }, timeoutMs);
      timer.unref?.();
      this.queue.once("ready", onReady);
      if (this.queue.status === "ready") {
        this.queue.off("ready", onReady);
        onReady();
      }
    });
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    await this.pub.publish(channel, JSON.stringify(payload));
  }

  async ping(): Promise<{ cache: boolean; queue: boolean }> {
    const check = (client: Redis) =>
      Promise.race([
        client.ping().then((reply) => reply === "PONG"),
        new Promise<boolean>((resolve) =>
          setTimeout(() => resolve(false), 1_000),
        ),
      ]).catch(() => false);
    const [cache, queue] = await Promise.all([
      check(this.cache),
      check(this.queue),
    ]);
    return { cache, queue };
  }

  async onModuleDestroy(): Promise<void> {
    const clients = [
      this.cache,
      this.queue,
      this.pubClient,
      this.subClient,
    ].filter((client): client is Redis => Boolean(client));
    await Promise.all(
      clients.map((client) => client.quit().catch(() => undefined)),
    );
  }
}
