import type { FeatureFlags } from "@/lib/api/types";
import { humanize } from "@/lib/format";
import type { SystemAlert, SystemHealth } from "@/services/platform";

export type HealthLevel = "ok" | "warn" | "down";

export interface SubsystemItem {
  id: string;
  group: "infrastructure" | "pipeline";
  name: string;
  purpose: string;
  level: HealthLevel;
  statusLabel: string;
  metric: string;
  secondaryMetric?: string;
  action?: {
    label: string;
    tab?: "errors" | "queues";
    href?: string;
  };
}

export const HEALTH_BADGE: Record<
  HealthLevel,
  { label: string; tone: "success" | "warning" | "danger" }
> = {
  ok: { label: "Working", tone: "success" },
  warn: { label: "Needs attention", tone: "warning" },
  down: { label: "Not working", tone: "danger" },
};

const UTC_TIMEZONES = new Set(["UTC", "Etc/UTC", "GMT"]);

function buildDatabaseSubsystem(
  services: SystemHealth["services"],
): SubsystemItem {
  const tzOk = UTC_TIMEZONES.has(services.databaseTimezone);
  const level: HealthLevel = !services.database ? "down" : tzOk ? "ok" : "warn";
  const statusLabel = !services.database
    ? "Cannot connect"
    : tzOk
      ? "Connected"
      : `Timezone is ${services.databaseTimezone} (expected UTC)`;

  return {
    id: "database",
    group: "infrastructure",
    name: "Database (PostgreSQL)",
    purpose: "Stores accounts, listings, applications, chat, and billing.",
    level,
    statusLabel,
    metric: `TZ: ${services.databaseTimezone}`,
    secondaryMetric: services.database ? "Primary link up" : "Unreachable",
  };
}

function buildRedisSubsystem(
  services: SystemHealth["services"],
): SubsystemItem {
  const ok = services.redisCache && services.redisQueue;
  const partial = services.redisCache || services.redisQueue;
  const level: HealthLevel = ok ? "ok" : partial ? "warn" : "down";
  const statusLabel = ok
    ? "Cache & queue connected"
    : `Cache: ${services.redisCache ? "OK" : "Down"} · Queue: ${services.redisQueue ? "OK" : "Down"}`;

  return {
    id: "redis",
    group: "infrastructure",
    name: "Redis (Cache & BullMQ)",
    purpose: "Backs session/cache reads and coordinates background queues.",
    level,
    statusLabel,
    metric: `Cache ${services.redisCache ? "OK" : "Down"}`,
    secondaryMetric: `Queue ${services.redisQueue ? "OK" : "Down"}`,
    action: ok ? undefined : { label: "Inspect queues", tab: "queues" },
  };
}

function buildStorageSubsystem(
  services: SystemHealth["services"],
  storageProvider: string,
): SubsystemItem {
  const isMemory = storageProvider === "memory";
  const level: HealthLevel = !services.storage
    ? "down"
    : isMemory
      ? "warn"
      : "ok";
  const statusLabel = !services.storage
    ? "Cannot reach bucket"
    : isMemory
      ? "Test mode: files are not persisted"
      : "Connected";

  return {
    id: "storage",
    group: "infrastructure",
    name: "File storage (Backblaze B2)",
    purpose: "Holds talent portfolios, auditions, and verification documents.",
    level,
    statusLabel,
    metric: `Driver: ${providerLabel(storageProvider)}`,
    secondaryMetric: services.storage ? "HEAD check passed" : "HEAD timed out",
  };
}

function buildWorkerSubsystem(
  seen: number | null,
  scheduleCount: number,
): SubsystemItem {
  const level: HealthLevel =
    seen === null || seen > 45 ? "down" : seen > 20 ? "warn" : "ok";
  const statusLabel =
    seen === null
      ? "Heartbeat never recorded"
      : seen > 45
        ? `Stopped ${seen} min ago`
        : seen === 0
          ? "Active just now"
          : `Seen ${seen} min ago`;

  return {
    id: "worker",
    group: "pipeline",
    name: "Background worker",
    purpose: "Dispatches notifications, emails, media jobs, and daily sweeps.",
    level,
    statusLabel,
    metric: seen === null ? "No heartbeat" : `${seen} min age`,
    secondaryMetric: `${scheduleCount} scheduled jobs`,
    action:
      level === "ok" ? undefined : { label: "Inspect queues", tab: "queues" },
  };
}

function buildOutboxSubsystem(outbox: SystemHealth["outbox"]): SubsystemItem {
  const level: HealthLevel =
    outbox.pending === 0 ? "ok" : outbox.lagMinutes > 15 ? "down" : "warn";
  const statusLabel =
    outbox.pending === 0
      ? "Queue clear · 0 waiting"
      : `${outbox.pending.toLocaleString("en-IN")} waiting · ${outbox.lagMinutes} min oldest`;

  return {
    id: "outbox",
    group: "pipeline",
    name: "Notifications & emails",
    purpose: "Transactional outbox delivering alerts to talent and companies.",
    level,
    statusLabel,
    metric: `${outbox.pending.toLocaleString("en-IN")} pending`,
    secondaryMetric:
      outbox.pending > 0 ? `${outbox.lagMinutes} min lag` : "0 min lag",
    action:
      level === "ok" ? undefined : { label: "Check queues", tab: "queues" },
  };
}

function buildMediaSubsystem(media: SystemHealth["media"]): SubsystemItem {
  const level: HealthLevel =
    media.stuck > 0 || media.failed24h > 0 ? "warn" : "ok";
  const statusLabel =
    media.stuck > 0
      ? `${media.stuck} stuck in processing`
      : media.failed24h > 0
        ? `${media.failed24h} failed in 24h`
        : "All uploads processed";

  return {
    id: "media",
    group: "pipeline",
    name: "Media uploads",
    purpose: "Validates and prepares uploaded photos, reels, and KYC files.",
    level,
    statusLabel,
    metric: `${media.stuck} stuck`,
    secondaryMetric: `${media.failed24h} failed (24h)`,
    action:
      level === "ok" ? undefined : { label: "Check errors", tab: "errors" },
  };
}

export function evaluateSubsystems(data: SystemHealth): SubsystemItem[] {
  return [
    buildDatabaseSubsystem(data.services),
    buildRedisSubsystem(data.services),
    buildStorageSubsystem(data.services, data.providers.storage),
    buildWorkerSubsystem(
      data.services.workerLastSeenMinutes,
      data.schedules.length,
    ),
    buildOutboxSubsystem(data.outbox),
    buildMediaSubsystem(data.media),
  ];
}

export interface ChannelDeliverySummary {
  channel: string;
  sent: number;
  failed: number;
  other: number;
  total: number;
  costPaise: number;
  successRate: number | null;
}

export function summarizeDeliveries(
  deliveries: SystemHealth["deliveries"],
): ChannelDeliverySummary[] {
  const byChannel = new Map<
    string,
    { sent: number; failed: number; other: number; costPaise: number }
  >();

  for (const row of deliveries) {
    const current = byChannel.get(row.channel) ?? {
      sent: 0,
      failed: 0,
      other: 0,
      costPaise: 0,
    };
    if (row.status === "SENT" || row.status === "DELIVERED") {
      current.sent += row.count;
    } else if (row.status === "FAILED" || row.status === "BOUNCED") {
      current.failed += row.count;
    } else {
      current.other += row.count;
    }
    current.costPaise += row.costPaise;
    byChannel.set(row.channel, current);
  }

  return Array.from(byChannel.entries())
    .map(([channel, stats]) => {
      const completed = stats.sent + stats.failed;
      const total = completed + stats.other;
      return {
        channel,
        ...stats,
        total,
        successRate:
          completed > 0
            ? Math.round((stats.sent / completed) * 1000) / 10
            : null,
      };
    })
    .sort((a, b) => b.total - a.total);
}

const PROVIDER_NAMES: Record<string, string> = {
  memory: "Memory (test)",
  console: "Console (dev)",
  mock: "Mock (dev)",
  b2: "Backblaze B2",
  s3: "S3 / B2",
  msg91: "MSG91",
  twilio: "Twilio",
  razorpay: "Razorpay",
  resend: "Resend",
};

export function providerLabel(raw: string): string {
  const key = raw.toLowerCase();
  return PROVIDER_NAMES[key] ?? humanize(raw);
}

export function isTestProvider(raw: string): boolean {
  const key = raw.toLowerCase();
  return (
    key === "memory" || key === "console" || key === "mock" || key === "dev"
  );
}

export const FLAG_META: {
  key: keyof FeatureFlags;
  label: string;
  criticalWhenOn?: boolean;
}[] = [
  { key: "maintenance", label: "Maintenance mode", criticalWhenOn: true },
  { key: "phoneLogin", label: "Phone sign-in" },
  { key: "googleLogin", label: "Google sign-in" },
  { key: "purchases", label: "Purchases" },
  { key: "featuredListings", label: "Featured posts" },
  { key: "emailNotifications", label: "Email notifications" },
  { key: "memberMfa", label: "Member 2FA" },
  { key: "chatReceipts", label: "Chat receipts" },
  { key: "chatPresence", label: "Chat presence" },
  { key: "e2eeChat", label: "E2EE chat" },
];

const JOB_DESCRIPTIONS: Record<string, { label: string; queue: string }> = {
  "refund.sweep": {
    label: "Auto-refund unresponded unlocks",
    queue: "credits",
  },
  "listings.autoclose": {
    label: "Close expired listings",
    queue: "maintenance",
  },
  "featured.expire": {
    label: "Expire featured post boosts",
    queue: "maintenance",
  },
  "verification.sla": {
    label: "Flag overdue verification SLAs",
    queue: "maintenance",
  },
  "audition.stale": {
    label: "Check stale audition submissions",
    queue: "maintenance",
  },
  "media.orphans": {
    label: "Prune orphaned media uploads",
    queue: "maintenance",
  },
  "media.sanitize-legacy": {
    label: "Sanitize legacy media metadata",
    queue: "maintenance",
  },
  "auth.purge": {
    label: "Purge expired tokens & sessions",
    queue: "maintenance",
  },
  "minors.birthday": {
    label: "Graduate minors turning 18",
    queue: "maintenance",
  },
  "metrics.rollup": {
    label: "Roll up daily platform metrics",
    queue: "maintenance",
  },
  "notifications.retention": {
    label: "Prune old notification records",
    queue: "maintenance",
  },
  "outbox.cleanup": {
    label: "Clean published outbox events",
    queue: "maintenance",
  },
  "e2ee.cleanup": {
    label: "Clean expired E2EE key bundles",
    queue: "maintenance",
  },
  "deletion.execute": {
    label: "Execute scheduled account deletions",
    queue: "maintenance",
  },
  "kyc.retention": { label: "Redact aged KYC documents", queue: "maintenance" },
  "suspensions.lift": {
    label: "Lift expired temporary suspensions",
    queue: "maintenance",
  },
  "applicants.digest": {
    label: "Send company applicant digests",
    queue: "notify",
  },
  "subscriptions.grant": {
    label: "Grant monthly subscription credits",
    queue: "billing",
  },
  "invitations.expire": {
    label: "Expire unanswered invitations",
    queue: "maintenance",
  },
  "payments.reconcile": {
    label: "Reconcile pending payment orders",
    queue: "billing",
  },
  "idempotency.cleanup": {
    label: "Purge expired idempotency keys",
    queue: "maintenance",
  },
  "admin.daily_summary": {
    label: "Send daily staff summary email",
    queue: "maintenance",
  },
  "social.refresh": {
    label: "Refresh creator social stats",
    queue: "maintenance",
  },
};

export function describeSchedule(job: string, every: string) {
  const meta = JOB_DESCRIPTIONS[job];
  let cadence = every;
  const cronMatch = /^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*$/.exec(every.trim());
  if (cronMatch) {
    const min = cronMatch[1].padStart(2, "0");
    const hour = cronMatch[2].padStart(2, "0");
    cadence = `Daily at ${hour}:${min} IST`;
  }
  return {
    label: meta?.label ?? humanize(job),
    queue: meta?.queue ?? "maintenance",
    cadence,
  };
}

export const QUEUE_DESCRIPTIONS: Record<string, string> = {
  notify: "In-app notifications & chat reveal alerts",
  email: "Transactional & digest emails",
  auth: "Login verification codes & password resets",
  sms: "OTP and SMS delivery",
  match: "Listing match fan-out to eligible talent",
  media: "Photo, audition video & document processing",
  moderation: "Automated chat & content safety checks",
  credits: "Wallet ledger & chat unlock refunds",
  billing: "Invoices, subscriptions & payment reconciliation",
  maintenance: "Daily sweeps, retention & metric rollups",
};

export interface AlertTarget {
  label: string;
  tab?: "errors" | "queues";
  href?: string;
  anchor?: string;
}

const SYSTEM_ALERT_TARGETS: Record<string, AlertTarget> = {
  worker: { label: "Inspect queues", tab: "queues" },
  outbox: { label: "Inspect queues", tab: "queues" },
  redis: { label: "Inspect queues", tab: "queues" },
  media: { label: "Inspect errors", tab: "errors" },
  deliveries: { label: "Inspect deliveries", anchor: "deliveries-24h" },
};

const ALERT_PREFIX_LABELS: [prefix: string, label: string][] = [
  ["/admin/reports", "Open reports"],
  ["/admin/payments", "Open payments"],
  ["/admin/verifications", "Open queue"],
  ["/admin/support", "Open support"],
  ["/admin/audit", "View audit log"],
  ["/admin/analytics", "View analytics"],
  ["/admin/users", "View users"],
];

export function resolveAlertTarget(alert: SystemAlert): AlertTarget {
  if (alert.href.includes("tab=errors")) {
    return { label: "Inspect errors", tab: "errors" };
  }
  if (alert.href.includes("tab=queues")) {
    return { label: "Inspect queues", tab: "queues" };
  }
  if (alert.href === "/admin/system") {
    return (
      SYSTEM_ALERT_TARGETS[alert.key] ?? {
        label: "Inspect infrastructure",
        anchor: "core-infrastructure",
      }
    );
  }
  const match = ALERT_PREFIX_LABELS.find(([prefix]) =>
    alert.href.startsWith(prefix),
  );
  return { label: match ? match[1] : "Open", href: alert.href };
}
