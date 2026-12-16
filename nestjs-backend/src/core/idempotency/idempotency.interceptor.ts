/**
 * @Idempotent() routes require `Idempotency-Key: <uuid>`.
 *  - first request: a short "in progress" lock, then the response is stored
 *    for 24 h (redis-queue, plus Postgres for durability)
 *  - replay with the same body: the stored response, `Idempotent-Replayed: true`
 *  - same key, different body: 409 IDEMPOTENCY_MISMATCH
 *  - concurrent duplicate: 409 REQUEST_IN_PROGRESS
 * Failed requests release the key so the client can retry.
 */
import {
  type CallHandler,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { HTTP_CODE_METADATA } from "@nestjs/common/constants";
import { Reflector } from "@nestjs/core";
import type { Prisma } from "@prisma/client";
import { from, lastValueFrom, type Observable } from "rxjs";
import { IDEMPOTENT_KEY } from "../../common/decorators/validation.decorators";
import type { HttpReply, HttpRequest } from "../../common/http/http-adapter";
import Logger from "../../shared/utils/logger.util";
import { sha256Hex } from "../crypto/hmac";
import { DomainError } from "../errors/domain-error";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";

const TTL_SECONDS = 24 * 3600;
const LOCK_SECONDS = 60;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface StoredResponse {
  state: "done";
  hash: string;
  status: number;
  body: unknown;
}
interface InProgress {
  state: "processing";
  hash: string;
}

const stableJson = (value: unknown): string =>
  JSON.stringify(value, (_key, item) => {
    if (typeof item === "bigint") return item.toString();
    if (item && typeof item === "object" && !Array.isArray(item)) {
      return Object.fromEntries(
        Object.entries(item as Record<string, unknown>).sort(([a], [b]) =>
          a.localeCompare(b),
        ),
      );
    }
    return item;
  });

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
    private readonly db: PrismaService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== "http") return next.handle();
    if (!this.reflector.get<boolean>(IDEMPOTENT_KEY, context.getHandler()))
      return next.handle();
    return from(this.handle(context, next));
  }

  private async handle(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<HttpRequest>();
    const reply = http.getResponse<HttpReply>();
    const header = req.headers["idempotency-key"];
    const key = Array.isArray(header) ? header[0] : header;
    if (!key || !UUID.test(key))
      throw new DomainError("IDEMPOTENCY_KEY_REQUIRED");

    const route = `${req.method} ${req.routeOptions?.url ?? req.url}`;
    const scope = `${req.user?.id ?? "anon"}:${route}:${key.toLowerCase()}`;
    const redisKey = this.redis.key("idem", sha256Hex(scope));
    const hash = sha256Hex(
      stableJson({ body: req.body ?? null, params: req.params ?? null }),
    );

    await this.redis.waitForQueueReady?.();
    const replay = await this.lookup(redisKey, scope, hash);
    if (replay) {
      reply.header("Idempotent-Replayed", "true");
      reply.status(replay.status);
      return replay.body;
    }

    const lock: InProgress = { state: "processing", hash };
    const acquired = await this.redis.queue.set(
      redisKey,
      JSON.stringify(lock),
      "EX",
      LOCK_SECONDS,
      "NX",
    );
    if (acquired !== "OK") {
      const again = await this.lookup(redisKey, scope, hash);
      if (again) {
        reply.header("Idempotent-Replayed", "true");
        reply.status(again.status);
        return again.body;
      }
      throw new DomainError("REQUEST_IN_PROGRESS");
    }

    let body: unknown;
    try {
      body = await lastValueFrom(next.handle(), { defaultValue: undefined });
    } catch (error) {
      await this.redis.queue.del(redisKey).catch(() => undefined);
      throw error;
    }
    const status =
      this.reflector.get<number>(HTTP_CODE_METADATA, context.getHandler()) ??
      (req.method === "POST" ? HttpStatus.CREATED : HttpStatus.OK);
    // The work is done: a failed store must not release the key, or a retry would repeat it.
    await this.store(redisKey, scope, req.user?.id, route, {
      state: "done",
      hash,
      status,
      body,
    }).catch((error) => Logger.error("Idempotency store failed", error));
    return body;
  }

  private async lookup(
    redisKey: string,
    scope: string,
    hash: string,
  ): Promise<StoredResponse | undefined> {
    const raw = await this.redis.queue.get(redisKey);
    let entry: StoredResponse | InProgress | undefined = raw
      ? JSON.parse(raw)
      : undefined;
    if (!entry) {
      const row = await this.db.idempotencyKey.findUnique({
        where: { key: sha256Hex(scope) },
      });
      if (row && row.expiresAt > new Date()) {
        entry = {
          state: "done",
          hash: row.requestHash,
          status: row.statusCode,
          body: row.response,
        };
      }
    }
    if (!entry) return undefined;
    if (entry.hash !== hash) throw new DomainError("IDEMPOTENCY_MISMATCH");
    if (entry.state === "processing")
      throw new DomainError("REQUEST_IN_PROGRESS");
    return entry;
  }

  private async store(
    redisKey: string,
    scope: string,
    memberId: string | undefined,
    route: string,
    entry: StoredResponse,
  ): Promise<void> {
    const json = stableJson(entry);
    await this.redis.queue.set(redisKey, json, "EX", TTL_SECONDS);
    if (!memberId) return;
    const response = JSON.parse(json).body as Prisma.InputJsonValue;
    await this.db.idempotencyKey
      .upsert({
        where: { key: sha256Hex(scope) },
        create: {
          key: sha256Hex(scope),
          memberId,
          route: route.slice(0, 200),
          requestHash: entry.hash,
          statusCode: entry.status,
          response: response ?? {},
          expiresAt: new Date(Date.now() + TTL_SECONDS * 1000),
        },
        update: {},
      })
      .catch(() => undefined);
  }
}
