"use client";

/** Analytics overview: KPIs against the previous period, growth, funnel, cities. */
import { useState } from "react";
import { BarChart } from "@/app/(app)/(admin)/admin/components/bar-chart";
import { LineChart } from "@/app/(app)/(admin)/admin/components/line-chart";
import {
  addDays,
  buckets,
  changeLabel,
  daily,
  type MetricRow,
  previousPeriod,
  sum,
} from "@/app/(app)/(admin)/admin/utils/analytics";
import { Section, StatCard } from "@/components/common/page-parts";
import { AnalyticsPageSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ErrorPanel } from "@/components/ui/query-state";
import { formatDate, formatPaise, todayIst } from "@/lib/format";
import { useAnalyticsSet } from "@/services/admin";
import { catalogLookups, useCatalog } from "@/services/catalog";

const METRICS = [
  "signups",
  "listings_created",
  "applications",
  "shortlists",
  "selections",
  "unlocks",
  "revenue_paise",
  "applications_by_city",
  "selections_by_city",
] as const;

type Rows = Record<(typeof METRICS)[number], MetricRow[]>;

const number = (v: number) => v.toLocaleString("en-IN");

function Funnel({ steps }: { steps: { label: string; value: number }[] }) {
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <ol className="space-y-2 text-sm">
      {steps.map((step) => (
        <li key={step.label}>
          <div className="flex justify-between">
            <span>{step.label}</span>
            <span className="font-medium tabular-nums">
              {number(step.value)}
            </span>
          </div>
          <div className="mt-1 h-2 rounded bg-muted" aria-hidden>
            <div
              className="h-2 rounded bg-brand"
              style={{ width: `${(step.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Selection rate per city against the platform average. */
function CityRates({
  rows,
  from,
  to,
}: {
  rows: Rows;
  from: string;
  to: string;
}) {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const applications = new Map<string, number>();
  for (const row of rows.applications_by_city)
    if (row.day >= from && row.day <= to && row.dimension)
      applications.set(
        row.dimension,
        (applications.get(row.dimension) ?? 0) + row.value,
      );
  const total = [...applications.values()].reduce((a, b) => a + b, 0);
  const selected = sum(rows.selections_by_city, from, to);
  const average = total ? Math.round((selected / total) * 100) : 0;
  const cities = [...applications.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([city, count]) => ({
      city,
      rate: Math.round(
        (sum(rows.selections_by_city, from, to, city) / count) * 100,
      ),
      count,
    }));
  return (
    <Section
      title="Selection rate by city"
      description={`Platform average ${average}%`}
    >
      {cities.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No applications in this period.
        </p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {cities.map((c) => (
            <li key={c.city} className="flex justify-between gap-3 py-2">
              <span>{look.city(Number(c.city)) || `City ${c.city}`}</span>
              <span className="tabular-nums">
                {c.rate}%{" "}
                <span className="text-muted-foreground">
                  ({c.rate >= average ? "+" : ""}
                  {c.rate - average} on average, {number(c.count)} applications)
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function AnalyticsOverview() {
  const [range, setRange] = useState(30);
  const to = todayIst();
  const from = addDays(to, -(range - 1));
  const prev = previousPeriod(from, to);
  const query = useAnalyticsSet(METRICS, prev.from, to);

  if (query.isLoading) return <AnalyticsPageSkeleton />;
  if (query.error)
    return <ErrorPanel error={query.error} onRetry={query.refetch} />;
  const rows = query.data as Rows;

  const of = (metric: keyof Rows, dimension?: string) => ({
    now: sum(rows[metric], from, to, dimension),
    before: sum(rows[metric], prev.from, prev.to, dimension),
  });
  const kpis: {
    label: string;
    now: number;
    before: number;
    money?: boolean;
  }[] = [
    { label: "Talent signups", ...of("signups", "TALENT") },
    { label: "Company signups", ...of("signups", "COMPANY") },
    { label: "Campaigns created", ...of("listings_created") },
    { label: "Applications", ...of("applications") },
    { label: "Shortlisted", ...of("shortlists") },
    { label: "Selected", ...of("selections") },
    { label: "Chat unlocks", ...of("unlocks") },
    { label: "Revenue", ...of("revenue_paise"), money: true },
  ];
  const talent = daily(rows.signups, from, to, "TALENT");
  const company = daily(rows.signups, from, to, "COMPANY");
  const weeks = Math.max(1, Math.round(range / 7));
  const campaigns = buckets(rows.listings_created, from, to, weeks);
  const unlocks = buckets(rows.unlocks, from, to, weeks);
  const direct = sum(rows.unlocks, from, to, "DIRECT");

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Period" className="flex justify-end gap-1">
        {[7, 30, 90].map((days) => (
          <Button
            key={days}
            size="sm"
            variant={days === range ? "default" : "outline"}
            aria-pressed={days === range}
            onClick={() => setRange(days)}
          >
            {days} days
          </Button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => (
          <StatCard
            key={kpi.label}
            label={kpi.label}
            value={kpi.money ? formatPaise(kpi.now) : number(kpi.now)}
            hint={changeLabel(kpi.now, kpi.before)}
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section>
          <LineChart
            title="Sign-up growth"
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
        </Section>
        <Section>
          <BarChart
            title="Revenue by period"
            data={buckets(rows.revenue_paise, from, to, 7)}
            format={formatPaise}
          />
        </Section>
        <Section title="Application funnel">
          <Funnel
            steps={[
              { label: "Applications", value: of("applications").now },
              { label: "Shortlisted", value: of("shortlists").now },
              { label: "Selected", value: of("selections").now },
            ]}
          />
        </Section>
        <Section
          title="Campaigns against unlocks"
          description={`Unlocks: ${number(of("unlocks").now - direct)} from applicants, ${number(direct)} direct outreach`}
        >
          <LineChart
            title="Per week"
            labels={campaigns.map((b) => b.label)}
            series={[
              { name: "Campaigns", values: campaigns.map((b) => b.value) },
              {
                name: "Unlocks",
                values: unlocks.map((b) => b.value),
                dashed: true,
              },
            ]}
          />
        </Section>
        <CityRates rows={rows} from={from} to={to} />
        <Section
          title="What changed"
          description={`${formatDate(from)} to ${formatDate(to)} against the ${range} days before`}
        >
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {kpis
              .filter((kpi) => kpi.now !== kpi.before)
              .map((kpi) => (
                <li key={kpi.label}>
                  {kpi.label}:{" "}
                  {kpi.money ? formatPaise(kpi.before) : number(kpi.before)} →{" "}
                  {kpi.money ? formatPaise(kpi.now) : number(kpi.now)} (
                  {changeLabel(kpi.now, kpi.before)})
                </li>
              ))}
            {kpis.every((kpi) => kpi.now === kpi.before) && (
              <li>Nothing changed between the two periods.</li>
            )}
          </ul>
        </Section>
      </div>
    </div>
  );
}
