/**
 * Builds the Fastify-based Nest application exactly as production runs it:
 * request ids + AsyncLocalStorage context, BFF-signed client IPs, access log
 * and HTTP metrics, raw bodies for webhooks, cookies, security headers,
 * strict CORS, BigInt-safe JSON and the Redis Socket.io adapter.
 * Shared by main.ts and the e2e test harness.
 */
import { installZodMessages } from "../core/errors/zod-messages";
import "reflect-metadata";
import { ConsoleLogger, type DynamicModule, type Type } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import type { FastifyRequest } from "fastify";
import {
  appVersion,
  clientKind,
  type HttpRequest,
  verifyBffClientIp,
} from "../common/http/http-adapter";
import {
  CORS_ALLOWED_HEADERS,
  CORS_EXPOSED_HEADERS,
  getCspConnectSrc,
  validateRequestOrigin,
} from "../config/cors.config";
import { envConfig } from "../config/env.validation";
import { metrics } from "../core/observability/metrics";
import {
  requestContext,
  resolveRequestId,
} from "../core/observability/request-context";
import { RedisIoAdapter } from "../core/realtime/redis-io.adapter";
import { RedisService } from "../core/redis/redis.service";
import Logger from "../shared/utils/logger.util";

/** Hides Nest's per-class bootstrap noise; runtime logs are unaffected. */
class ConciseLogger extends ConsoleLogger {
  override log(message: unknown, context?: string) {
    if (
      context &&
      [
        "InstanceLoader",
        "RoutesResolver",
        "RouterExplorer",
        "NestFactory",
        "NestApplication",
        "WebSocketsController",
      ].includes(context)
    ) {
      return;
    }
    super.log(message, context);
  }
}

function trustProxy(): string | ((address: string, hop: number) => boolean) {
  // Reverse-proxy CIDRs when configured; otherwise exactly one reverse-proxy hop.
  return (
    envConfig.TRUST_PROXY_CIDRS ?? ((_address: string, hop: number) => hop < 1)
  );
}

const bigintSafe = (payload: unknown): string => {
  try {
    return JSON.stringify(payload);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return JSON.stringify(payload, (_k, value) =>
      typeof value === "bigint" ? value.toString() : value,
    );
  }
};

export async function createHttpApp(
  rootModule: Type | DynamicModule,
  /** shutdownHooks: false when the caller orders shutdown itself (embedded worker). */
  options: { silent?: boolean; shutdownHooks?: boolean } = {},
): Promise<NestFastifyApplication> {
  installZodMessages();
  const adapter = new FastifyAdapter({
    trustProxy: trustProxy(),
    bodyLimit: 100 * 1024,
    genReqId: (req: {
      headers: Record<string, string | string[] | undefined>;
    }) => resolveRequestId(req.headers["x-request-id"]),
    requestIdHeader: false,
  });

  const app = await NestFactory.create<NestFastifyApplication>(
    rootModule,
    adapter,
    {
      bufferLogs: false,
      rawBody: true,
      logger: options.silent ? false : new ConciseLogger(),
    },
  );
  const fastify = app.getHttpAdapter().getInstance();

  fastify.addHook("onRequest", (req: FastifyRequest, reply, done) => {
    const request = req as HttpRequest;
    request.trustedClientIp = verifyBffClientIp(req);
    reply.header("X-Request-Id", req.id);
    requestContext.run(
      {
        requestId: req.id,
        clientKind: clientKind(req),
        appVersion: appVersion(req),
      },
      done,
    );
  });
  fastify.addHook("onSend", (_req: FastifyRequest, reply, payload, done) => {
    const ctx = requestContext.get();
    if (ctx && !reply.sent) {
      const parts: string[] = [];
      if (ctx.dbMs !== undefined) {
        parts.push(
          `db;dur=${ctx.dbMs.toFixed(1)};desc="q=${ctx.dbCount ?? 0}"`,
        );
      }
      if (ctx.redisMs !== undefined) {
        parts.push(
          `redis;dur=${ctx.redisMs.toFixed(1)};desc="c=${ctx.redisCount ?? 0}"`,
        );
      }
      if (ctx.guardMs !== undefined) {
        parts.push(`guard;dur=${ctx.guardMs.toFixed(1)}`);
      }
      parts.push(`app;dur=${reply.elapsedTime.toFixed(1)}`);
      reply.header("Server-Timing", parts.join(", "));
    }
    done(null, payload);
  });
  fastify.addHook("onResponse", (req: FastifyRequest, reply, done) => {
    const route = req.routeOptions?.url ?? "unmatched";
    const seconds = reply.elapsedTime / 1000;
    metrics.httpDuration.observe(
      { method: req.method, route, status: String(reply.statusCode) },
      seconds,
    );
    Logger.request(
      req.method,
      route,
      reply.statusCode,
      Math.round(reply.elapsedTime),
      {
        memberId: (req as HttpRequest).user?.id,
        client: clientKind(req),
        appVersion: appVersion(req),
      },
    );
    done();
  });
  fastify.setReplySerializer(bigintSafe);

  await app.register(import("@fastify/cookie") as never);
  const isProd = envConfig.NODE_ENV === "production";
  await app.register(import("@fastify/helmet") as never, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        connectSrc: getCspConnectSrc(),
        frameAncestors: ["'none'"],
      },
    },
    hsts: isProd
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    frameguard: { action: "deny" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  });

  app.enableCors({
    origin: ((
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Same-origin and native mobile clients send no Origin header.
      if (!origin) return callback(null, true);
      return callback(null, validateRequestOrigin(origin).allowed);
    }) as never,
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: [
      ...CORS_ALLOWED_HEADERS,
      "Idempotency-Key",
      "X-Client",
      "X-Session-Scope",
      "X-App-Version",
      "X-Request-Id",
      "Accept-Language",
    ],
    exposedHeaders: [
      ...CORS_EXPOSED_HEADERS,
      "X-Request-Id",
      "Idempotent-Replayed",
    ],
    maxAge: 86400,
    optionsSuccessStatus: 200,
  });

  app.useWebSocketAdapter(new RedisIoAdapter(app, app.get(RedisService)));
  if (options.shutdownHooks !== false) app.enableShutdownHooks();
  return app;
}
