/**
 * worker process: BullMQ consumers, schedules and the outbox relay (no public
 * HTTP). Start with PROCESS_ROLE=worker (npm scripts and the image set it).
 */
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { WorkerModule } from "./worker.module";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ["error", "warn"],
  });
  app.enableShutdownHooks();
}

bootstrap().catch((error) => {
  // biome-ignore lint/suspicious/noConsole: fatal boot error before the logger is available
  console.error("Failed to start worker:", error);
  process.exit(1);
});
