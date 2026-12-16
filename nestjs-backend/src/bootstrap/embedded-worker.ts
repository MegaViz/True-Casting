/**
 * Runs WorkerModule (consumers, schedules, outbox relay, heartbeat) as a
 * second Nest context inside the api process (RUN_WORKER_IN_API). Shared by
 * main.ts and the embedded-worker e2e test.
 */
import type { INestApplicationContext } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { WorkerModule } from "../worker.module";

export function startEmbeddedWorker(): Promise<INestApplicationContext> {
  return NestFactory.createApplicationContext(WorkerModule, {
    logger: ["error", "warn"],
  });
}

/** Worker first (relay stops, consumers drain in-flight jobs), then HTTP. */
export async function closeApiAndWorker(
  app: INestApplicationContext,
  worker: INestApplicationContext,
): Promise<void> {
  await worker.close();
  await app.close();
}
