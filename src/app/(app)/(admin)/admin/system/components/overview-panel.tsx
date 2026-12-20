"use client";

import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  describeSchedule,
  evaluateSubsystems,
  FLAG_META,
  HEALTH_BADGE,
  isTestProvider,
  providerLabel,
  resolveAlertTarget,
  type SubsystemItem,
  summarizeDeliveries,
} from "@/app/(app)/(admin)/admin/system/utils/system-helpers";
import { PageTitle, Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock,
  FileUp,
  Layers,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Server,
  Settings2,
  SlidersHorizontal,
  Smartphone,
  TriangleAlert,
  UploadCloud,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/ui/status-badge";
import { TablePagination } from "@/components/ui/table-pagination";
import { formatPaise, formatRelative, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SystemHealth } from "@/services/platform";

export type SystemTab = "overview" | "errors" | "queues";

const SUBSYSTEM_ICONS: Record<string, typeof Server> = {
  database: Server,
  redis: Layers,
  storage: UploadCloud,
  worker: Settings2,
  outbox: Bell,
  media: FileUp,
};

const ALERT_TONE = {
  critical: { tone: "danger", label: "Critical" },
  warning: { tone: "warning", label: "Warning" },
  info: { tone: "info", label: "Notice" },
} as const;

const CHANNEL_ICON: Record<string, typeof Mail> = {
  EMAIL: Mail,
  SMS: Smartphone,
  PUSH: Bell,
  IN_APP: MessageSquare,
};

function SubsystemRow({
  item,
  onSelectTab,
}: {
  item: SubsystemItem;
  onSelectTab: (tab: SystemTab) => void;
}) {
  const Icon = SUBSYSTEM_ICONS[item.id] ?? Server;
  const badge = HEALTH_BADGE[item.level];
  const isBroken = item.level !== "ok";

  return (
    <div
      className={cn(
        "flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between",
        isBroken && "bg-surface-raised/45",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cn(
            "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
            item.level === "down"
              ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              : item.level === "warn"
                ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
                : "border-border/80 bg-surface-raised text-muted-foreground",
          )}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-foreground">{item.name}</p>
            <Pill tone={badge.tone}>{badge.label}</Pill>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {item.purpose}
          </p>
          <p
            className={cn(
              "pt-0.5 text-xs font-medium",
              item.level === "down"
                ? "text-red-700 dark:text-red-300"
                : item.level === "warn"
                  ? "text-amber-800 dark:text-amber-300"
                  : "text-foreground",
            )}
          >
            {item.statusLabel}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-row items-center justify-between gap-2 pl-12 sm:flex-col sm:items-end sm:pl-0">
        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          <span className="rounded-md border border-border/80 bg-surface-raised px-2 py-0.5 font-mono text-xs tabular-nums text-foreground">
            {item.metric}
          </span>
          {item.secondaryMetric && (
            <span className="rounded-md border border-border/70 bg-background px-2 py-0.5 font-mono text-xs tabular-nums text-muted-foreground">
              {item.secondaryMetric}
            </span>
          )}
        </div>
        {item.action?.tab && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => onSelectTab(item.action!.tab!)}
          >
            {item.action.label}
            <ArrowRight className="h-3 w-3" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}

const VERDICT_BANNER_STYLE = {
  ok: "bg-emerald-50/50 dark:bg-emerald-950/15",
  warn: "bg-amber-50/60 dark:bg-amber-950/20",
  down: "bg-red-50/60 dark:bg-red-950/20",
} as const;

const VERDICT_ICON_STYLE = {
  ok: "border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300",
  warn: "border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  down: "border-red-200 bg-red-100 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300",
} as const;

function VerdictIcon({ state }: { state: "ok" | "warn" | "down" }) {
  if (state === "ok") return <CheckCircle2 className="h-5 w-5" aria-hidden />;
  if (state === "down") return <AlertCircle className="h-5 w-5" aria-hidden />;
  return <TriangleAlert className="h-5 w-5" aria-hidden />;
}

function buildVerdict(
  data: SystemHealth,
  subsystems: SubsystemItem[],
): {
  state: "ok" | "warn" | "down";
  healthyCount: number;
  criticalAlerts: number;
  headline: string;
  detail: string;
} {
  const healthyCount = subsystems.filter((s) => s.level === "ok").length;
  const downCount = subsystems.filter((s) => s.level === "down").length;
  const warnCount = subsystems.filter((s) => s.level === "warn").length;
  const criticalAlerts = data.alerts.filter(
    (a) => a.severity === "critical",
  ).length;
  const state =
    downCount > 0 || criticalAlerts > 0
      ? "down"
      : warnCount > 0 || data.alerts.length > 0
        ? "warn"
        : "ok";

  if (state === "ok") {
    return {
      state,
      healthyCount,
      criticalAlerts,
      headline: "All systems operational",
      detail:
        "Database, Redis, storage, worker, outbox, and media processing are all healthy.",
    };
  }

  const issueCount = data.alerts.length || warnCount;
  const headline =
    downCount > 0
      ? `${downCount} ${downCount === 1 ? "subsystem" : "subsystems"} offline`
      : `${issueCount} ${issueCount === 1 ? "item needs" : "items need"} attention`;

  return {
    state,
    healthyCount,
    criticalAlerts,
    headline,
    detail: `${healthyCount} of ${subsystems.length} subsystems healthy · ${data.alerts.length} active alert${data.alerts.length === 1 ? "" : "s"}.`,
  };
}

function AlertActionButton({
  alert,
  onSelectTab,
}: {
  alert: SystemHealth["alerts"][number];
  onSelectTab: (tab: SystemTab) => void;
}) {
  const target = resolveAlertTarget(alert);
  if (target.tab) {
    const nextTab = target.tab;
    return (
      <Button size="sm" variant="outline" onClick={() => onSelectTab(nextTab)}>
        {target.label}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </Button>
    );
  }
  if (target.href) {
    return (
      <Button size="sm" variant="outline" asChild>
        <Link href={target.href as Route}>
          {target.label}
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </Button>
    );
  }
  if (target.anchor) {
    return (
      <Button size="sm" variant="outline" asChild>
        <a href={`#${target.anchor}`}>
          {target.label}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </a>
      </Button>
    );
  }
  return <span className="text-xs text-muted-foreground">{target.label}</span>;
}

type VitalHighlight = "danger" | "warning" | undefined;

function buildVitalStats(
  data: SystemHealth,
  criticalAlerts: number,
): readonly { label: string; value: string; highlight: VitalHighlight }[] {
  const alertHighlight: VitalHighlight =
    criticalAlerts > 0
      ? "danger"
      : data.alerts.length > 0
        ? "warning"
        : undefined;
  const outboxHighlight: VitalHighlight =
    data.outbox.lagMinutes > 15
      ? "danger"
      : data.outbox.pending > 0
        ? "warning"
        : undefined;
  const mediaHighlight: VitalHighlight =
    data.media.stuck > 0 || data.media.failed24h > 0 ? "warning" : undefined;
  const workerAge = data.services.workerLastSeenMinutes;
  const workerHighlight: VitalHighlight =
    workerAge === null || workerAge > 45 ? "danger" : undefined;

  return [
    {
      label: "Active alerts",
      value: data.alerts.length.toLocaleString("en-IN"),
      highlight: alertHighlight,
    },
    {
      label: "Outbox backlog",
      value:
        data.outbox.pending > 0
          ? `${data.outbox.pending.toLocaleString("en-IN")} (${data.outbox.lagMinutes}m)`
          : "0 waiting",
      highlight: outboxHighlight,
    },
    {
      label: "Media uploads (24h)",
      value: `${data.media.stuck} stuck · ${data.media.failed24h} failed`,
      highlight: mediaHighlight,
    },
    {
      label: "Worker heartbeat",
      value: workerAge === null ? "Not running" : `${workerAge} min ago`,
      highlight: workerHighlight,
    },
  ];
}

function VerdictAndAlertsDeck({
  data,
  subsystems,
  onRefresh,
  refreshing,
  onSelectTab,
}: {
  data: SystemHealth;
  subsystems: SubsystemItem[];
  onRefresh: () => void;
  refreshing: boolean;
  onSelectTab: (tab: SystemTab) => void;
}) {
  const verdict = buildVerdict(data, subsystems);
  const verdictTone =
    verdict.state === "ok"
      ? "success"
      : verdict.state === "warn"
        ? "warning"
        : "danger";
  const vitalStats = buildVitalStats(data, verdict.criticalAlerts);

  return (
    <section
      aria-label="Platform operational status and active alerts"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div
        role="status"
        className={cn(
          "flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between",
          VERDICT_BANNER_STYLE[verdict.state],
        )}
      >
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
              VERDICT_ICON_STYLE[verdict.state],
            )}
          >
            <VerdictIcon state={verdict.state} />
          </span>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold tracking-tight text-foreground sm:text-lg">
                {verdict.headline}
              </h2>
              <Pill tone={verdictTone}>
                {verdict.healthyCount}/{subsystems.length} healthy
              </Pill>
            </div>
            <p className="text-xs text-muted-foreground sm:text-[13px]">
              {verdict.detail}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>Checked {formatRelative(data.generatedAt)}</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={onRefresh}
            loading={refreshing}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            Check again
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 divide-y divide-border/70 border-t border-border/70 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {vitalStats.map((stat) => (
          <div key={stat.label} className="px-4 py-2.5">
            <dt className="text-xs font-medium text-muted-foreground">
              {stat.label}
            </dt>
            <dd
              className={cn(
                "mt-0.5 text-sm font-semibold tabular-nums",
                stat.highlight === "danger"
                  ? "text-red-700 dark:text-red-300"
                  : stat.highlight === "warning"
                    ? "text-amber-800 dark:text-amber-300"
                    : "text-foreground",
              )}
            >
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="border-t border-border/70">
        <div className="flex items-center justify-between gap-2 bg-surface-raised/60 px-4 py-2">
          <p className="text-xs font-semibold tracking-tight text-foreground">
            Active incidents &amp; leadership alerts
          </p>
          <span className="text-xs tabular-nums text-muted-foreground">
            {data.alerts.length} {data.alerts.length === 1 ? "alert" : "alerts"}
          </span>
        </div>
        {data.alerts.length === 0 ? (
          <p className="px-4 py-3 text-xs text-muted-foreground">
            No active incidents or SLA warnings across queues, payments, or
            infrastructure.
          </p>
        ) : (
          <ul className="divide-y divide-border/70">
            {data.alerts.map((alert) => {
              const severity = ALERT_TONE[alert.severity];
              return (
                <li
                  key={alert.key}
                  className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Pill tone={severity.tone} className="shrink-0">
                      {severity.label}
                    </Pill>
                    <span className="min-w-0 break-words text-sm text-foreground">
                      {alert.title}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center justify-end">
                    <AlertActionButton
                      alert={alert}
                      onSelectTab={onSelectTab}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

function deliveryRateTone(rate: number | null): string {
  if (rate === null) return "bg-muted-foreground/40";
  if (rate >= 95) return "bg-emerald-500";
  if (rate >= 85) return "bg-amber-500";
  return "bg-red-500";
}

function DeliveriesSection({
  deliveries,
}: {
  deliveries: SystemHealth["deliveries"];
}) {
  const deliveryRows = useMemo(
    () => summarizeDeliveries(deliveries),
    [deliveries],
  );
  const deliveryTotals = useMemo(
    () =>
      deliveryRows.reduce(
        (acc, r) => ({
          sent: acc.sent + r.sent,
          failed: acc.failed + r.failed,
          other: acc.other + r.other,
          costPaise: acc.costPaise + r.costPaise,
        }),
        { sent: 0, failed: 0, other: 0, costPaise: 0 },
      ),
    [deliveryRows],
  );

  return (
    <Section
      id="deliveries-24h"
      title="Deliveries (last 24 h)"
      description="Notification and email dispatch volume, failure rate, and provider spend."
      bodyClassName={deliveryRows.length === 0 ? "p-4" : "p-0"}
    >
      {deliveryRows.length === 0 ? (
        <EmptyState
          compact
          illustration="inbox"
          title="No deliveries in the last 24 hours"
          description="Email, SMS, and push dispatch counts will appear here once messages are sent."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="px-4 py-2.5 font-medium">
                  Channel
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Sent
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Failed
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Queued
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Success rate
                </th>
                <th scope="col" className="px-4 py-2.5 text-right font-medium">
                  Cost
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {deliveryRows.map((row) => {
                const Icon = CHANNEL_ICON[row.channel] ?? Bell;
                return (
                  <tr key={row.channel}>
                    <th
                      scope="row"
                      className="px-4 py-2.5 text-left font-medium text-foreground"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Icon
                          className="h-3.5 w-3.5 text-muted-foreground"
                          aria-hidden
                        />
                        <span>{humanize(row.channel)}</span>
                      </span>
                    </th>
                    <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                      {row.sent.toLocaleString("en-IN")}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-2.5 text-right tabular-nums",
                        row.failed > 0
                          ? "font-semibold text-red-700 dark:text-red-300"
                          : "text-muted-foreground",
                      )}
                    >
                      {row.failed.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                      {row.other.toLocaleString("en-IN")}
                    </td>
                    <td className="min-w-28 px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
                          aria-hidden
                        >
                          <div
                            className={cn(
                              "h-full rounded-full",
                              deliveryRateTone(row.successRate),
                            )}
                            style={{ width: `${row.successRate ?? 0}%` }}
                          />
                        </div>
                        <span className="w-11 text-right text-xs tabular-nums text-muted-foreground">
                          {row.successRate === null
                            ? "—"
                            : `${row.successRate}%`}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-foreground">
                      {formatPaise(row.costPaise)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-surface-raised/60 text-xs font-semibold text-foreground">
                <td className="px-4 py-2">Total (24 h)</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {deliveryTotals.sent.toLocaleString("en-IN")}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {deliveryTotals.failed.toLocaleString("en-IN")}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {deliveryTotals.other.toLocaleString("en-IN")}
                </td>
                <td className="px-3 py-2 text-muted-foreground">—</td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {formatPaise(deliveryTotals.costPaise)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Section>
  );
}

function ProvidersAndFlagsSection({
  providers,
  featureFlags,
}: {
  providers: SystemHealth["providers"];
  featureFlags: SystemHealth["featureFlags"];
}) {
  return (
    <Section
      title="Providers & feature flags"
      description="Configured external drivers and active platform switches."
      actions={
        <Button size="sm" variant="outline" asChild>
          <Link href={"/admin/app-config" as Route}>
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
            App controls
          </Link>
        </Button>
      }
      bodyClassName="space-y-4"
    >
      <div>
        <p className="mb-2 text-xs font-semibold text-muted-foreground">
          External providers
        </p>
        <dl className="divide-y divide-border/70 rounded-lg border border-border/80 bg-surface-raised/40">
          {(
            [
              ["OTP & SMS", providers.otp],
              ["Payments", providers.payments],
              ["File storage", providers.storage],
            ] as const
          ).map(([label, raw]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
            >
              <dt className="text-xs font-medium text-muted-foreground">
                {label}
              </dt>
              <dd>
                <Pill tone={isTestProvider(raw) ? "warning" : "neutral"}>
                  {providerLabel(raw)}
                </Pill>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold text-muted-foreground">
          Live feature switches
        </p>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {FLAG_META.map((flag) => {
            const enabled = Boolean(featureFlags[flag.key]);
            const alertOn = Boolean(flag.criticalWhenOn && enabled);
            return (
              <div
                key={flag.key}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs",
                  alertOn
                    ? "border-red-200 bg-red-50/70 dark:border-red-900 dark:bg-red-950/30"
                    : "border-border/80 bg-background",
                )}
              >
                <span className="truncate font-medium text-foreground">
                  {flag.label}
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold",
                    alertOn
                      ? "bg-red-600 text-white"
                      : enabled
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {enabled ? "On" : "Off"}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </Section>
  );
}

export function OverviewPanel({
  data,
  onRefresh,
  refreshing,
  onSelectTab,
}: {
  data: SystemHealth;
  onRefresh: () => void;
  refreshing: boolean;
  onSelectTab: (tab: SystemTab) => void;
}) {
  const [scheduleSearch, setScheduleSearch] = useState("");
  const [schedulePage, setSchedulePage] = useState(0);
  const [schedulePageSize, setSchedulePageSize] = useState(10);

  const subsystems = useMemo(() => evaluateSubsystems(data), [data]);
  const infrastructure = useMemo(
    () => subsystems.filter((s) => s.group === "infrastructure"),
    [subsystems],
  );
  const pipeline = useMemo(
    () => subsystems.filter((s) => s.group === "pipeline"),
    [subsystems],
  );

  const schedules = useMemo(() => {
    const q = scheduleSearch.trim().toLowerCase();
    return data.schedules
      .map((s) => ({
        rawJob: s.job,
        rawEvery: s.every,
        ...describeSchedule(s.job, s.every),
      }))
      .filter((item) => {
        if (!q) return true;
        return (
          item.rawJob.toLowerCase().includes(q) ||
          item.label.toLowerCase().includes(q) ||
          item.queue.toLowerCase().includes(q) ||
          item.cadence.toLowerCase().includes(q)
        );
      });
  }, [data.schedules, scheduleSearch]);

  const safeSchedulePage = Math.min(
    schedulePage,
    Math.max(0, Math.ceil(schedules.length / schedulePageSize) - 1),
  );
  const visibleSchedules = schedules.slice(
    safeSchedulePage * schedulePageSize,
    (safeSchedulePage + 1) * schedulePageSize,
  );

  return (
    <div className="space-y-5">
      <VerdictAndAlertsDeck
        data={data}
        subsystems={subsystems}
        onRefresh={onRefresh}
        refreshing={refreshing}
        onSelectTab={onSelectTab}
      />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Section
          id="core-infrastructure"
          title="Core infrastructure"
          description="Primary database, Redis cache/queue brokers, and file object storage."
          bodyClassName="p-0"
        >
          <div className="divide-y divide-border/70">
            {infrastructure.map((item) => (
              <SubsystemRow
                key={item.id}
                item={item}
                onSelectTab={onSelectTab}
              />
            ))}
          </div>
        </Section>

        <Section
          title="Async pipeline & workers"
          description="Background worker liveness, transactional outbox queue, and media pipeline."
          bodyClassName="p-0"
        >
          <div className="divide-y divide-border/70">
            {pipeline.map((item) => (
              <SubsystemRow
                key={item.id}
                item={item}
                onSelectTab={onSelectTab}
              />
            ))}
          </div>
        </Section>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <DeliveriesSection deliveries={data.deliveries} />
        <ProvidersAndFlagsSection
          providers={data.providers}
          featureFlags={data.featureFlags}
        />
      </div>

      <Section
        title="Scheduled background jobs"
        description="Automated sweeps, SLA checks, retention tasks, and daily rollups executed by the worker."
        actions={
          <Input
            value={scheduleSearch}
            onChange={(e) => {
              setScheduleSearch(e.target.value);
              setSchedulePage(0);
            }}
            placeholder="Filter schedules…"
            aria-label="Filter scheduled jobs"
            icon={<Search className="h-3.5 w-3.5" />}
            inputSize="sm"
            wrapperClassName="w-full sm:w-56"
          />
        }
        bodyClassName="p-0"
      >
        {schedules.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">
            {scheduleSearch.trim()
              ? `No scheduled jobs match “${scheduleSearch.trim()}”.`
              : "No scheduled background jobs configured."}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th scope="col" className="px-4 py-2.5 font-medium">
                      Task
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Job key
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Queue
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-right font-medium"
                    >
                      Cadence
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {visibleSchedules.map((s) => (
                    <tr key={s.rawJob}>
                      <th
                        scope="row"
                        className="px-4 py-2.5 text-left font-medium text-foreground"
                      >
                        {s.label}
                      </th>
                      <td className="px-3 py-2.5 font-mono text-xs text-muted-foreground">
                        {s.rawJob}
                      </td>
                      <td className="px-3 py-2.5">
                        <Pill tone="neutral">{s.queue}</Pill>
                      </td>
                      <td className="px-4 py-2.5 text-right text-xs font-medium whitespace-nowrap tabular-nums text-foreground">
                        {s.cadence}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {schedules.length > 10 && (
              <TablePagination
                pageIndex={safeSchedulePage}
                pageSize={schedulePageSize}
                currentCount={visibleSchedules.length}
                totalItems={schedules.length}
                onPageChange={setSchedulePage}
                onPageSizeChange={(next) => {
                  setSchedulePageSize(next);
                  setSchedulePage(0);
                }}
                className="border-t border-border px-4 py-2.5"
              />
            )}
          </>
        )}
      </Section>
    </div>
  );
}

export function SystemHeaderMeta({ data }: { data?: SystemHealth }) {
  if (!data) return null;
  const verdict = buildVerdict(data, evaluateSubsystems(data));
  const tone =
    verdict.state === "down"
      ? "danger"
      : verdict.state === "warn"
        ? "warning"
        : "success";
  const label =
    verdict.state === "down"
      ? "Action required"
      : verdict.state === "warn"
        ? "Attention"
        : "Healthy";
  return <Pill tone={tone}>{label}</Pill>;
}

export function SystemTitleShell({
  meta,
  actions,
}: {
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <PageTitle
      eyebrow="Platform observability"
      title="System health"
      meta={meta}
      description="Live infrastructure status, incident alerts, notification deliveries, server errors, and background queues."
      actions={actions}
    />
  );
}
