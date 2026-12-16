/**
 * Queue and job registry (docs/BACKEND_ARCHITECTURE.md §5.3). Every job name
 * belongs to exactly one queue; producers only name the job.
 */
import type { JobsOptions } from "bullmq";

/** Push and WhatsApp get their own queues with the real adapters (integration track). */
export const QUEUES = {
  notify: { concurrency: 6, attempts: 5 },
  email: { concurrency: 4, attempts: 5 },
  /** Login codes and reset requests: separate so notification bursts cannot delay them. */
  auth: { concurrency: 4, attempts: 3 },
  sms: { concurrency: 4, attempts: 2 },
  match: { concurrency: 1, attempts: 3 },
  media: { concurrency: 2, attempts: 3 },
  moderation: { concurrency: 4, attempts: 3 },
  credits: { concurrency: 4, attempts: 5 },
  billing: { concurrency: 2, attempts: 8 },
  maintenance: { concurrency: 1, attempts: 3 },
} as const;

export type QueueName = keyof typeof QUEUES;

export const JOBS = {
  "notify.dispatch": "notify",
  "notify.dispatchMany": "notify",
  "email.send": "email",
  "auth.email": "auth",
  "auth.reset_request": "auth",
  "sms.send": "sms",
  "match.fanout": "match",
  "media.process": "media",
  "chat.moderation": "moderation",
  "chat.reveal": "notify",
  "refund.check": "credits",
  "invoice.generate": "billing",
  "applications.decline-remaining": "maintenance",
  "export.build": "maintenance",
  // Schedules (job schedulers, worker only).
  "refund.sweep": "credits",
  "listings.autoclose": "maintenance",
  "featured.expire": "maintenance",
  "promotion.apply": "billing",
  "invitations.expire": "maintenance",
  "verification.sla": "maintenance",
  "audition.stale": "maintenance",
  "media.orphans": "maintenance",
  "media.sanitize-legacy": "maintenance",
  "auth.purge": "maintenance",
  "minors.birthday": "maintenance",
  "metrics.rollup": "maintenance",
  "notifications.retention": "maintenance",
  "outbox.cleanup": "maintenance",
  "e2ee.cleanup": "maintenance",
  "deletion.execute": "maintenance",
  "kyc.retention": "maintenance",
  "suspensions.lift": "maintenance",
  "applicants.digest": "notify",
  "subscriptions.grant": "billing",
  "payments.reconcile": "billing",
  "idempotency.cleanup": "maintenance",
  "admin.daily_summary": "maintenance",
  "social.refresh": "maintenance",
} as const satisfies Record<string, QueueName>;

export type JobName = keyof typeof JOBS;

/** Repeating schedules: every N ms, or a cron pattern in Asia/Kolkata. */
export const SCHEDULES: { job: JobName; every?: number; cron?: string }[] = [
  { job: "refund.sweep", every: 15 * 60_000 },
  { job: "listings.autoclose", every: 15 * 60_000 },
  { job: "featured.expire", every: 15 * 60_000 },
  { job: "verification.sla", every: 30 * 60_000 },
  { job: "audition.stale", every: 60 * 60_000 },
  { job: "media.orphans", cron: "0 3 * * *" },
  { job: "media.sanitize-legacy", every: 10 * 60_000 },
  { job: "auth.purge", every: 60 * 60_000 },
  { job: "minors.birthday", cron: "0 1 * * *" },
  { job: "metrics.rollup", every: 15 * 60_000 },
  { job: "notifications.retention", cron: "30 2 * * *" },
  { job: "outbox.cleanup", cron: "45 2 * * *" },
  { job: "e2ee.cleanup", cron: "0 3 * * *" },
  { job: "deletion.execute", every: 60 * 60_000 },
  { job: "kyc.retention", cron: "15 3 * * *" },
  { job: "suspensions.lift", every: 15 * 60_000 },
  { job: "applicants.digest", every: 60 * 60_000 },
  { job: "subscriptions.grant", every: 60 * 60_000 },
  { job: "invitations.expire", every: 60 * 60_000 },
  { job: "payments.reconcile", every: 15 * 60_000 },
  { job: "idempotency.cleanup", cron: "0 5 * * *" },
  { job: "admin.daily_summary", cron: "0 9 * * *" },
  { job: "social.refresh", cron: "0 4 * * *" },
];

export function defaultJobOptions(queue: QueueName): JobsOptions {
  return {
    attempts: QUEUES[queue].attempts,
    backoff: { type: "exponential", delay: 1_000 },
    removeOnComplete: 1_000,
    removeOnFail: { age: 14 * 24 * 3600 },
  };
}
