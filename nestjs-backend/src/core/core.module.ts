/**
 * Cross-cutting platform services, available everywhere without imports.
 * Feature modules only add business logic on top of these.
 */
import { Global, Module } from "@nestjs/common";
import { AdaptersModule } from "./adapters/adapters.module";
import { AuditWriter } from "./audit/audit.writer";
import { CacheService } from "./cache/cache.service";
import { FeatureFlagsService } from "./config/feature-flags.service";
import { SecurityPolicyService } from "./config/security-policy.service";
import { OutboxRelay } from "./events/outbox.relay";
import { OutboxWriter } from "./events/outbox.writer";
import { I18nService } from "./i18n/i18n.service";
import { TelemetryService } from "./observability/telemetry.service";
import { prismaProvider } from "./prisma/prisma.service";
import { JobRegistry } from "./queue/job-registry";
import { QueueService } from "./queue/queue.service";
import { RateLimiterService } from "./rate-limit/rate-limiter.service";
import { RealtimeService } from "./realtime/realtime.service";
import { RedisService } from "./redis/redis.service";
import { SessionService } from "./session/session.service";
import { StorageService } from "./storage/storage.service";

const providers = [
  prismaProvider,
  RedisService,
  CacheService,
  RateLimiterService,
  OutboxWriter,
  OutboxRelay,
  JobRegistry,
  QueueService,
  StorageService,
  I18nService,
  FeatureFlagsService,
  SecurityPolicyService,
  SessionService,
  AuditWriter,
  RealtimeService,
  TelemetryService,
];

@Global()
@Module({
  imports: [AdaptersModule],
  providers,
  exports: [...providers, AdaptersModule],
})
export class CoreModule {}
