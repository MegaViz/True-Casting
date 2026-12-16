/**
 * Probes: /livez (process only), /readyz and /health (Postgres + both Redis
 * instances, each within 1 s; a cache-only outage is "degraded" but ready). /metrics serves Prometheus metrics behind the
 * METRICS_TOKEN bearer (required in production); Nginx should also block it publicly.
 */
import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { z } from "zod";
import { Public } from "../../common/decorators/public.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import { ApiDoc, ZBody } from "../../common/decorators/validation.decorators";
import type { HttpReply, HttpRequest } from "../../common/http/http-adapter";
import { API_VERSION } from "../../config/api.config";
import { pgPool } from "../../config/db.config";
import { project } from "../../config/project";
import { DomainError } from "../../core/errors/domain-error";
import {
  metrics,
  metricsAuthorized,
  metricsRegistry,
} from "../../core/observability/metrics";
import { TelemetryService } from "../../core/observability/telemetry.service";
import { PrismaService } from "../../core/prisma/prisma.service";
import { RedisService } from "../../core/redis/redis.service";

const webVitalsSchema = z.object({
  name: z.enum(["LCP", "INP", "CLS", "FCP", "TTFB"]),
  value: z.number().finite().nonnegative().max(120_000),
  rating: z.enum(["good", "needs-improvement", "poor"]).optional(),
  route: z
    .string()
    .min(1)
    .max(120)
    .regex(/^\/[a-zA-Z0-9/_:@[\]-]*$/),
});

const withTimeout = <T>(promise: Promise<T>, ms: number, fallback: T) =>
  Promise.race([
    promise.catch(() => fallback),
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);

@Public()
@Controller()
export class HealthController {
  constructor(
    private readonly db: PrismaService,
    private readonly redis: RedisService,
    private readonly telemetry: TelemetryService,
  ) {}

  @Get()
  root() {
    return {
      success: true,
      data: {
        service: project.name,
        status: "ok",
        version: API_VERSION,
      },
    };
  }

  @Get("favicon.ico")
  @HttpCode(HttpStatus.NO_CONTENT)
  favicon() {
    return;
  }

  @Get(["health", "readyz", "api/v1/health"])
  async health(@Res({ passthrough: true }) reply: HttpReply) {
    const [database, redis] = await Promise.all([
      withTimeout(
        this.db.$queryRaw`SELECT 1`.then(() => true),
        1_000,
        false,
      ),
      this.redis.ping(),
    ]);
    // Cache Redis down: still ready (requests fall back to Postgres), reported as degraded (Q-R1).
    // Postgres or queue Redis down: not ready (writes and jobs would fail).
    const ready = database && redis.queue;
    const status = !ready ? "unhealthy" : redis.cache ? "healthy" : "degraded";
    reply.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    reply.header("Cache-Control", "no-store");
    return {
      status,
      degraded: redis.cache ? [] : ["cache"],
      checks: { database, redisCache: redis.cache, redisQueue: redis.queue },
      version: API_VERSION,
      timestamp: new Date().toISOString(),
    };
  }

  @Get("livez")
  live() {
    return { status: "alive", uptimeSeconds: Math.round(process.uptime()) };
  }

  @Get("metrics")
  async metrics(
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    if (!metricsAuthorized(req.headers.authorization))
      throw new DomainError("NOT_FOUND");
    metrics.dbPool.set({ state: "total" }, pgPool.totalCount);
    metrics.dbPool.set({ state: "idle" }, pgPool.idleCount);
    metrics.dbPool.set({ state: "waiting" }, pgPool.waitingCount);
    reply.header("Content-Type", metricsRegistry.contentType);
    return metricsRegistry.metrics();
  }

  @RequireTrustedOrigin()
  @RateLimit("publicRead")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDoc({
    summary: "Report Web Vitals RUM sample by normalized route",
    tags: ["telemetry"],
  })
  @Post("api/v1/telemetry/web-vitals")
  recordWebVitals(
    @ZBody(webVitalsSchema) body: z.infer<typeof webVitalsSchema>,
  ) {
    if (body.name === "CLS") {
      metrics.webVitalCls.observe({ route: body.route }, body.value);
    } else {
      metrics.webVitals.observe(
        { metric: body.name, route: body.route },
        body.value,
      );
    }
    this.telemetry.count(
      `web_vital_${body.name.toLowerCase()}`,
      `${body.route}:${body.rating ?? "unknown"}`,
    );
  }
}
