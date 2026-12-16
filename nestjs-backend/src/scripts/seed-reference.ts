/** Usage: npm run db:seed:reference (idempotent; safe on every deploy). */
import { Redis } from "ioredis";
import { prisma } from "../config/db.config";
import { envConfig } from "../config/env.validation";
import { KEY_PREFIX } from "../core/redis/redis.service";
import { seedReferenceData } from "./reference-data";

async function invalidateCatalogCache() {
  const redis = new Redis(envConfig.REDIS_CACHE_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    connectTimeout: 1000,
    commandTimeout: 500,
    retryStrategy: () => null,
  });
  redis.on("error", () => {});
  try {
    await redis.connect();
    const tagKey = `${KEY_PREFIX}tag:catalog`;
    const tagged = await redis.smembers(tagKey);
    const keys = new Set([
      ...tagged,
      tagKey,
      `${KEY_PREFIX}catalog:en`,
      `${KEY_PREFIX}catalog:te`,
      `${KEY_PREFIX}catalog:hi`,
      `${KEY_PREFIX}catalog:codes`,
    ]);
    if (keys.size > 0) await redis.del(...keys);
  } catch {
    // Redis may not be running during offline seeding.
  } finally {
    await redis.quit().catch(() => redis.disconnect());
  }
}

seedReferenceData(prisma, envConfig.SUPPORT_EMAIL)
  .then(async () => {
    await invalidateCatalogCache();
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.log("Reference data is up to date.");
  })
  .catch((error) => {
    // biome-ignore lint/suspicious/noConsole: CLI script output
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
