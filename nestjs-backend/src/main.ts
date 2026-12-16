/**
 * api process: HTTP (Fastify) + Socket.io. With RUN_WORKER_IN_API (production
 * default) it also runs the background worker in-process; otherwise jobs run
 * in worker.ts.
 */
import "reflect-metadata";
// First: sets PROCESS_ROLE before the logger and connections are created.
import "./config/env.validation";
import { AppModule } from "./app.module";
import {
  closeApiAndWorker,
  startEmbeddedWorker,
} from "./bootstrap/embedded-worker";
import { createHttpApp } from "./bootstrap/http-app";
import { printStartupBanner } from "./bootstrap/startup-banner";
import { prisma } from "./config/db.config";
import { envConfig } from "./config/env.validation";
import Logger from "./shared/utils/logger.util";

async function bootstrap(): Promise<void> {
  const embedded = envConfig.RUN_WORKER_IN_API;
  const app = await createHttpApp(AppModule, { shutdownHooks: !embedded });
  await prisma.$connect();
  await app.listen(envConfig.PORT, "0.0.0.0");

  const server = app.getHttpServer();
  server.requestTimeout = 30_000;
  // Above typical load-balancer idle timeouts so sockets are never reused after close.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  if (embedded) {
    // A failed worker boot exits the process so the platform restarts it, instead of serving without jobs.
    const worker = await startEmbeddedWorker().catch((error: unknown) => {
      throw new Error("Embedded worker failed to start", { cause: error });
    });
    let closing = false;
    for (const signal of ["SIGTERM", "SIGINT"] as const) {
      process.on(signal, () => {
        if (closing) return;
        closing = true;
        Logger.info("Shutting down api and worker", { signal });
        closeApiAndWorker(app, worker).then(
          () => process.exit(0),
          (error: unknown) => {
            Logger.error("Shutdown failed", error);
            process.exit(1);
          },
        );
      });
    }
  }

  printStartupBanner({
    port: envConfig.PORT,
    appName: embedded
      ? "True Casting API + worker (NestJS + Fastify)"
      : "True Casting API (NestJS + Fastify)",
  });
}

bootstrap().catch((error) => {
  // biome-ignore lint/suspicious/noConsole: fatal boot error before the logger is available
  console.error("Failed to start API server:", error);
  process.exit(1);
});
