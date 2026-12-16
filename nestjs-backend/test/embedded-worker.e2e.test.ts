/**
 * Single-process deployment (RUN_WORKER_IN_API): the api and the embedded
 * worker boot side by side, the worker writes its heartbeat and consumes real
 * BullMQ jobs, and the ordered shutdown closes both cleanly.
 */
process.env.JOBS_INLINE = "false";

import type { INestApplicationContext } from "@nestjs/common";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { AppModule } from "../src/app.module";
import {
  closeApiAndWorker,
  startEmbeddedWorker,
} from "../src/bootstrap/embedded-worker";
import { createHttpApp } from "../src/bootstrap/http-app";
import { pgPool, prisma } from "../src/config/db.config";
import { envConfig } from "../src/config/env.validation";
import { QueueService } from "../src/core/queue/queue.service";
import { JOBS } from "../src/core/queue/queues";
import { RedisService } from "../src/core/redis/redis.service";

let app: NestFastifyApplication;
let worker: INestApplicationContext;
let redis: RedisService;

beforeAll(async () => {
  app = await createHttpApp(AppModule, { silent: true, shutdownHooks: false });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  redis = app.get(RedisService);
  await redis.cache.flushdb();
  worker = await startEmbeddedWorker();
});

afterAll(async () => {
  await redis.cache.flushdb().catch(() => undefined);
  await prisma.$disconnect();
  await pgPool.end().catch(() => undefined);
});

test("the embedded worker serves no port of its own", () => {
  expect(envConfig.WORKER_HTTP_ENABLED).toBe(false);
});

test("api and worker run in one process", async () => {
  const heartbeat = await redis.cache.get(redis.key("worker:heartbeat"));
  expect(Number(heartbeat)).toBeGreaterThan(Date.now() - 60_000);

  const health = await app.inject({ method: "GET", url: "/health" });
  expect(health.statusCode).toBe(200);

  // A queued job is picked up by the in-process consumers.
  const queues = app.get(QueueService);
  const jobId = `embedded-${Date.now()}`;
  await queues.add("metrics.rollup", {}, { jobId });
  const queue = queues.queue(JOBS["metrics.rollup"]);
  const deadline = Date.now() + 20_000;
  let state = await queue.getJobState(jobId);
  while (state !== "completed" && state !== "failed" && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    state = await queue.getJobState(jobId);
  }
  expect(state).toBe("completed");
});

test("shutdown closes the worker, then the api", async () => {
  await expect(closeApiAndWorker(app, worker)).resolves.toBeUndefined();
});
