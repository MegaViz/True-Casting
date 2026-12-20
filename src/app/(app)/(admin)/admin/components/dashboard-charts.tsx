"use client";

/** Admin dashboard charts: sign-ups by account type, revenue by period and the monthly target. */
import { BarChart } from "@/app/(app)/(admin)/admin/components/bar-chart";
import { LineChart } from "@/app/(app)/(admin)/admin/components/line-chart";
import {
  addDays,
  buckets,
  daily,
  periodSignals,
  sum,
} from "@/app/(app)/(admin)/admin/utils/analytics";
import { BarChartSkeleton } from "@/components/common/skeletons";
import { ErrorPanel } from "@/components/ui/query-state";
import { formatDate, formatPaise, todayIst } from "@/lib/format";
import { useAnalyticsSet } from "@/services/admin";

const METRICS = ["signups", "revenue_paise"] as const;

export function DashboardCharts({
  targetPaise,
}: {
  targetPaise: number | null;
}) {
  const to = todayIst();
  const from = addDays(to, -29);
  const monthStart = `${to.slice(0, 8)}01`;
  const start = monthStart < from ? monthStart : from;
  const query = useAnalyticsSet(METRICS, start, to);

  if (query.isLoading)
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <BarChartSkeleton title="Sign-ups, last 30 days" />
        <BarChartSkeleton title="Revenue by period" />
      </div>
    );
  if (query.error)
    return <ErrorPanel error={query.error} onRetry={query.refetch} />;

  const signups = query.data.signups ?? [];
  const revenue = query.data.revenue_paise ?? [];
  const talent = daily(signups, from, to, "TALENT");
  const company = daily(signups, from, to, "COMPANY");
  const periods = buckets(revenue, from, to, 7);
  const signals = periodSignals(periods);
  const monthDays = daily(revenue, monthStart, to);
  let running = 0;
  const cumulative = monthDays.map((d) => (running += d.value));
  const monthRevenue = sum(revenue, monthStart, to);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <LineChart
          title="Sign-ups, last 30 days"
          labels={talent.map((d) => d.label)}
          series={[
            { name: "Talent", values: talent.map((d) => d.value) },
            {
              name: "Companies",
              values: company.map((d) => d.value),
              dashed: true,
            },
          ]}
        />
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Talent</dt>
            <dd className="font-semibold tabular-nums">
              {sum(signups, from, to, "TALENT").toLocaleString("en-IN")}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Companies</dt>
            <dd className="font-semibold tabular-nums">
              {sum(signups, from, to, "COMPANY").toLocaleString("en-IN")}
            </dd>
          </div>
        </dl>
      </section>
      <section className="space-y-3 rounded-xl border border-border bg-card p-4">
        <BarChart
          title="Revenue by period, last 30 days"
          data={periods}
          format={formatPaise}
        />
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Growth signal</dt>
            <dd className="font-medium">
              {signals.growth ?? "Not enough data"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Best period</dt>
            <dd className="font-medium">
              {signals.best
                ? `${formatDate(signals.best.label)} to ${formatDate(signals.best.end)} (${signals.best.share}%)`
                : "No revenue yet"}
            </dd>
          </div>
        </dl>
        {targetPaise !== null && targetPaise > 0 && (
          <LineChart
            title={`Month to date: ${formatPaise(monthRevenue)} of ${formatPaise(targetPaise)} target (${Math.round((monthRevenue / targetPaise) * 100)}%)`}
            labels={monthDays.map((d) => d.label)}
            series={[{ name: "Revenue this month", values: cumulative }]}
            target={{ label: "Monthly target", value: targetPaise }}
            format={formatPaise}
            height={130}
          />
        )}
      </section>
    </div>
  );
}
