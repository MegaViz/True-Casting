/**
 * Worker runtime: BullMQ consumers for every queue, repeatable job
 * schedulers, the outbox relay loop and, when WORKER_HTTP_ENABLED (standalone
 * worker.ts), an internal /health + /metrics server on WORKER_PORT. Runs as
 * its own process or embedded in the api (RUN_WORKER_IN_API, main.ts).
 * Graceful shutdown closes consumers first.
 */
import http from "node:http";
import {
  Injectable,
  Module,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { Worker } from "bullmq";
import { envConfig } from "./config/env.validation";
import { OutboxRelay } from "./core/events/outbox.relay";
import {
  metrics,
  metricsAuthorized,
  metricsRegistry,
} from "./core/observability/metrics";
import { requestContext } from "./core/observability/request-context";
import { TelemetryService } from "./core/observability/telemetry.service";
import { PrismaService } from "./core/prisma/prisma.service";
import { JobRegistry } from "./core/queue/job-registry";
import { BULL_PREFIX, QueueService } from "./core/queue/queue.service";
import {
  JOBS,
  type JobName,
  QUEUES,
  type QueueName,
  SCHEDULES,
} from "./core/queue/queues";
import { RedisService } from "./core/redis/redis.service";
import { ProcessorsModule } from "./processors.module";
import Logger from "./shared/utils/logger.util";

@Injectable()
export class WorkerRuntime
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private workers: Worker[] = [];
  private server?: http.Server;
  private gauges?: ReturnType<typeof setInterval>;

  constructor(
    private readonly registry: JobRegistry,
    private readonly queues: QueueService,
    private readonly relay: OutboxRelay,
    private readonly redis: RedisService,
    private readonly db: PrismaService,
    private readonly telemetry: TelemetryService,
  ) {}

  private readonly heartbeatKey = "worker:heartbeat";

  async onApplicationBootstrap(): Promise<void> {
    const missing = (Object.keys(JOBS) as JobName[]).filter(
      (job) => !this.registry.has(job),
    );
    if (missing.length > 0)
      throw new Error(`Jobs without handlers: ${missing.join(", ")}`);

    for (const name of Object.keys(QUEUES) as QueueName[]) {
      const worker = new Worker(
        name,
        (job) =>
          requestContext.run({ requestId: `job:${job.id}` }, () =>
            this.registry.run(job.name as JobName, job.data),
          ),
        {
          connection: this.redis.queue,
          prefix: BULL_PREFIX,
          concurrency: QUEUES[name].concurrency,
        },
      );
      worker.on("error", (error: Error) => {
        Logger.warn("BullMQ worker error", {
          queue: name,
          message: error.message,
        });
      });
      worker.on("failed", (job, error) => {
        Logger.warn("Job failed", {
          queue: name,
          job: job?.name,
          attempts: job?.attemptsMade,
          message: error.message,
        });
        this.telemetry.error({
          source: "JOB",
          location: job?.name ?? name,
          error,
          requestId: job ? `job:${job.id}` : undefined,
        });
      });
      this.workers.push(worker);
    }

    await this.redis.waitForQueueReady(10_000);

    for (const schedule of SCHEDULES) {
      await this.queues
        .queue(JOBS[schedule.job])
        .upsertJobScheduler(
          schedule.job,
          schedule.every
            ? { every: schedule.every }
            : { pattern: schedule.cron as string, tz: "Asia/Kolkata" },
          { name: schedule.job, data: {} },
        );
    }

    this.relay.start();
    await this.touchHeartbeat();
    await this.queues
      .add("metrics.rollup", {}, { jobId: `startup-rollup-${Date.now()}` })
      .catch(() => undefined);
    this.gauges = setInterval(() => {
      void this.touchHeartbeat();
      void this.reportQueueGauges();
    }, 30_000);
    this.gauges.unref();
    if (envConfig.WORKER_HTTP_ENABLED) {
      this.server = http.createServer(
        (req, res) => void this.serveInternal(req, res),
      );
      this.server.listen(envConfig.WORKER_PORT, "0.0.0.0");
    }
    Logger.success("Worker started", {
      role: envConfig.PROCESS_ROLE,
      queues: Object.keys(QUEUES).length,
      schedules: SCHEDULES.length,
      port: this.server ? envConfig.WORKER_PORT : undefined,
    });
  }

  private async touchHeartbeat(): Promise<void> {
    await this.redis.cache
      .set(this.redis.key(this.heartbeatKey), String(Date.now()), "EX", 120)
      .catch(() => undefined);
  }

  private async reportQueueGauges(): Promise<void> {
    for (const name of Object.keys(QUEUES) as QueueName[]) {
      const counts = await this.queues
        .queue(name)
        .getJobCounts("waiting", "active", "delayed", "failed")
        .catch(() => ({}) as Record<string, number>);
      for (const [state, value] of Object.entries(counts))
        metrics.queueJobs.set({ queue: name, state }, value);
    }
  }

  private async serveInternal(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    if (req.url === "/metrics") {
      if (!metricsAuthorized(req.headers.authorization)) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, { "Content-Type": metricsRegistry.contentType });
      res.end(await metricsRegistry.metrics());
      return;
    }
    if (req.url === "/health" || req.url === "/readyz") {
      const [redis, database] = await Promise.all([
        this.redis.ping(),
        this.db.$queryRaw`SELECT 1`.then(
          () => true,
          () => false,
        ),
      ]);
      const healthy = redis.cache && redis.queue && database;
      res.writeHead(healthy ? 200 : 503, {
        "Content-Type": "application/json",
      });
      res.end(
        JSON.stringify({
          status: healthy ? "healthy" : "unhealthy",
          checks: { database, ...redis },
        }),
      );
      return;
    }
    res.writeHead(404).end();
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.gauges) clearInterval(this.gauges);
    await this.relay.stop();
    await Promise.all(this.workers.map((worker) => worker.close()));
    await new Promise<void>((resolve) =>
      this.server ? this.server.close(() => resolve()) : resolve(),
    );
  }
}

@Module({
  imports: [ProcessorsModule],
  providers: [WorkerRuntime],
})
export class WorkerModule {}
