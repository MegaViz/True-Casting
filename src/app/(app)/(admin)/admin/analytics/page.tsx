"use client";

/** Analytics (Admin): sticky export header action, compact filter bar, 3-col KPIs, 2-col chart & dimension breakdown. */
import dynamic from "next/dynamic";
import { Suspense, useId, useMemo } from "react";
import { AnalyticsOverview } from "@/app/(app)/(admin)/admin/analytics/components/analytics-overview";
import { InsightPanel } from "@/app/(app)/(admin)/admin/analytics/components/insight-views";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import {
  Field,
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import {
  AnalyticsPageSkeleton,
  BarChartSkeleton,
} from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-picker";
import { Download } from "@/components/ui/icons";
import { QueryState } from "@/components/ui/query-state";
import { OptionSelect } from "@/components/ui/select";
import { TabBar } from "@/components/ui/tab-bar";
import { useUrlState } from "@/hooks/use-url-state";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatPaise, humanize, todayIst } from "@/lib/format";
import {
  ANALYTICS_METRICS,
  LEVEL_METRICS,
  useAnalytics,
} from "@/services/admin";
import type { InsightView } from "@/services/platform";

const BarChart = dynamic(
  () =>
    import("@/app/(app)/(admin)/admin/components/bar-chart").then(
      (m) => m.BarChart,
    ),
  {
    ssr: false,
    loading: () => <BarChartSkeleton />,
  },
);

function daysAgo(days: number): string {
  const date = new Date(`${todayIst()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

function Explorer() {
  const id = useId();
  const [params, setParams] = useUrlState(["metric", "from", "to"] as const);
  const metric = params.metric || "signups";
  const from = params.from || daysAgo(29);
  const to = params.to || todayIst();
  const series = useAnalytics(metric, from, to);
  const money = metric.endsWith("_paise");
  const level = LEVEL_METRICS.includes(metric);
  const format = (value: number) =>
    money ? formatPaise(value) : value.toLocaleString("en-IN");

  const view = useMemo(() => {
    const rows = series.data?.series ?? [];
    const byDay = new Map<string, number>();
    const byDimension = new Map<string, number>();
    for (const row of rows) {
      byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.value);
      const key = row.dimension ?? "total";
      byDimension.set(key, (byDimension.get(key) ?? 0) + row.value);
    }
    const days: { label: string; value: number }[] = [];
    for (
      let d = new Date(`${from}T00:00:00Z`);
      d <= new Date(`${to}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1)
    ) {
      const key = d.toISOString().slice(0, 10);
      days.push({ label: key, value: byDay.get(key) ?? 0 });
    }
    return {
      days,
      total: rows.reduce((sum, r) => sum + r.value, 0),
      dimensions: [...byDimension.entries()].sort((a, b) => b[1] - a[1]),
      rows,
    };
  }, [series.data, from, to]);

  const exportCsv = () => {
    downloadCsv(
      `${metric}-${from}-${to}.csv`,
      toCsv([
        ["day", "dimension", "value"],
        ...view.rows.map((r) => [r.day, r.dimension, r.value]),
      ]),
    );
  };

  const exportButton = (
    <Button
      size="sm"
      variant="outline"
      disabled={view.rows.length === 0}
      onClick={exportCsv}
    >
      <Download className="h-3.5 w-3.5" /> Export CSV
    </Button>
  );

  return (
    <div className="space-y-4">
      <PageHeaderActions>{exportButton}</PageHeaderActions>
      <div className="flex justify-end lg:hidden">{exportButton}</div>
      <Section>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:max-w-2xl">
            <Field id={`${id}-metric`} label="Metric">
              <OptionSelect
                id={`${id}-metric`}
                value={metric}
                onValueChange={(value) => setParams({ metric: value })}
                options={ANALYTICS_METRICS.map((m) => ({
                  value: m,
                  label: humanize(m.replace("_paise", "")),
                }))}
              />
            </Field>
            <Field id={`${id}-range`} label="Date range">
              <DateRangePicker
                id={`${id}-range`}
                from={from}
                to={to}
                max={todayIst()}
                presets={[
                  { label: "Last 7 days", from: daysAgo(6), to: todayIst() },
                  { label: "Last 30 days", from: daysAgo(29), to: todayIst() },
                  { label: "Last 90 days", from: daysAgo(89), to: todayIst() },
                ]}
                onChange={(next) =>
                  setParams({ from: next.from, to: next.to || next.from })
                }
              />
            </Field>
          </div>
          <div className="flex items-center justify-end gap-1">
            {[7, 30, 90].map((range) => (
              <Button
                key={range}
                size="sm"
                variant={
                  from === daysAgo(range - 1) && to === todayIst()
                    ? "default"
                    : "outline"
                }
                onClick={() =>
                  setParams({ from: daysAgo(range - 1), to: todayIst() })
                }
              >
                {range}d
              </Button>
            ))}
          </div>
        </div>
      </Section>
      <QueryState query={series} skeleton={<AnalyticsPageSkeleton />}>
        {() => (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border/90 bg-border/60 sm:grid-cols-3">
              <div className="bg-card px-4 py-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  {level ? "Latest" : "Total in range"}
                </p>
                <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-foreground">
                  {format(
                    level
                      ? (view.days.findLast((d) => d.value > 0)?.value ?? 0)
                      : view.total,
                  )}
                </p>
              </div>
              <div className="bg-card px-4 py-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Daily average
                </p>
                <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-foreground">
                  {format(
                    Math.round(
                      view.total /
                        Math.max(
                          1,
                          // A level has no value on days before it was measured.
                          level
                            ? view.days.filter((d) => d.value > 0).length
                            : view.days.length,
                        ),
                    ),
                  )}
                </p>
              </div>
              <div className="bg-card px-4 py-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Peak day
                </p>
                <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-foreground">
                  {format(Math.max(0, ...view.days.map((d) => d.value)))}
                </p>
              </div>
            </div>
            <div
              className={
                view.dimensions.length > 1
                  ? "grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_20rem]"
                  : ""
              }
            >
              <Section>
                <BarChart
                  title={`${humanize(metric.replace("_paise", ""))} per day`}
                  data={view.days}
                  format={format}
                />
              </Section>
              {view.dimensions.length > 1 && !level && (
                <Section title="By dimension">
                  <ul className="divide-y divide-border text-sm">
                    {view.dimensions.map(([dimension, value]) => (
                      <li
                        key={dimension}
                        className="flex justify-between py-2 first:pt-0 last:pb-0"
                      >
                        <span>{humanize(dimension)}</span>
                        <span className="font-medium tabular-nums">
                          {format(value)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}

const INSIGHT_TABS: { value: InsightView; label: string }[] = [
  { value: "engagement", label: "Engagement" },
  { value: "retention", label: "Retention" },
  { value: "funnels", label: "Funnels" },
  { value: "marketplace", label: "Marketplace" },
  { value: "revenue", label: "Revenue" },
  { value: "adoption", label: "Feature adoption" },
  { value: "operations", label: "Operations" },
];
const VIEW_PARAMS = ["view", "days"] as const;

function Analytics() {
  const [params, setParams] = useUrlState(VIEW_PARAMS);
  const insight = INSIGHT_TABS.find((tab) => tab.value === params.view)?.value;
  const view = insight ?? (params.view === "explore" ? "explore" : "overview");
  const days = [7, 30, 90, 365].find((d) => String(d) === params.days) ?? 30;
  return (
    <div className="space-y-4">
      <PageTitle
        title="Analytics"
        description="How the platform is used, what it earns and where it loses people."
      />
      <TabBar
        label="Analytics view"
        value={view}
        onChange={(value) => setParams({ view: value })}
        items={[
          { value: "overview", label: "Overview" },
          ...INSIGHT_TABS,
          { value: "explore", label: "Explore metrics" },
        ]}
      />
      {insight && insight !== "retention" && (
        <div
          role="group"
          aria-label="Period"
          className="flex justify-end gap-1"
        >
          {[7, 30, 90, 365].map((d) => (
            <Button
              key={d}
              size="sm"
              variant={d === days ? "default" : "outline"}
              aria-pressed={d === days}
              onClick={() => setParams({ days: d })}
            >
              {d === 365 ? "1 year" : `${d} days`}
            </Button>
          ))}
        </div>
      )}
      {insight ? (
        <InsightPanel view={insight} days={days} />
      ) : view === "overview" ? (
        <AnalyticsOverview />
      ) : (
        <Explorer />
      )}
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <RequirePermission permission="analytics.read">
      <Suspense>
        <Analytics />
      </Suspense>
    </RequirePermission>
  );
}
