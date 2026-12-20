"use client";

/** Super Admin dashboard: 4-col KPI strip, 3-column operational workspace, and 2-column 30d charts. */
import type { Route } from "next";
import Link from "next/link";
import {
  RequirePermission,
  useAdminPermissions,
} from "@/app/(app)/(admin)/admin/components/admin-context";
import { AlertList } from "@/app/(app)/(admin)/admin/components/alert-list";
import { DashboardCharts } from "@/app/(app)/(admin)/admin/components/dashboard-charts";
import { change } from "@/app/(app)/(admin)/admin/utils/analytics";
import {
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import { AdminDashboardSkeleton } from "@/components/common/skeletons";
import {
  SlateStatCard,
  type SlateTone,
} from "@/components/common/slate-stat-card";
import { Button } from "@/components/ui/button";
import {
  ArrowUpRight,
  Ban,
  Briefcase,
  Building2,
  Clock,
  Download,
  Flag,
  IndianRupee,
  Users,
} from "@/components/ui/icons";
import { QueryState } from "@/components/ui/query-state";
import type { AdminDashboard } from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatPaise, formatRelative, humanize, todayIst } from "@/lib/format";
import {
  useAdminDashboard,
  useAdminReports,
  useVerificationQueue,
} from "@/services/admin";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { useSystemHealth } from "@/services/platform";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function trendHint(
  trend: { current: number; previous: number },
  suffix: string,
  format = (value: number) => value.toLocaleString("en-IN"),
): string {
  const value = change(trend.current, trend.previous);
  if (value === null) return `${format(trend.current)} new ${suffix}`;
  return `${value > 0 ? "+" : ""}${value}% ${suffix}`;
}

/** Every dashboard figure as one CSV. */
function downloadReport(d: AdminDashboard) {
  const rupees = (paise: number) => paise / 100;
  const rows: (string | number)[][] = [
    ["Section", "Figure", "Value"],
    ["Totals", "Talent", d.totals.talent],
    ["Totals", "Companies", d.totals.companies],
    ["Totals", "Verified companies", d.totals.verifiedCompanies],
    ["Totals", "Active campaigns", d.totals.activeCampaigns],
    ["Totals", "Suspended or blocked accounts", d.totals.suspendedAccounts],
    [
      "Totals",
      "Revenue this month (INR)",
      rupees(d.totals.revenueThisMonthPaise),
    ],
    ["Trends", "Talent sign-ups this month", d.trends.talent.current],
    [
      "Trends",
      "Talent sign-ups, same days last month",
      d.trends.talent.previous,
    ],
    ["Trends", "Company sign-ups this month", d.trends.companies.current],
    [
      "Trends",
      "Company sign-ups, same days last month",
      d.trends.companies.previous,
    ],
    [
      "Trends",
      "Revenue, same days last month (INR)",
      rupees(d.trends.revenuePaise.previous),
    ],
    ["Trends", "Campaigns created this week", d.trends.campaignsThisWeek],
    ["Queues", "Company verifications", d.pendingVerifications.companies],
    ["Queues", "Talent KYC", d.pendingVerifications.kyc],
    ["Queues", "Minors", d.pendingVerifications.minors],
    ["Queues", "Past 24 h SLA", d.slaBreaches],
    ["Queues", "Listings under review", d.listingsUnderReview],
    ["Queues", "Flagged messages", d.flaggedMessages],
    ...Object.entries(d.openReportsByPriority).map(([priority, count]) => [
      "Open reports",
      priority,
      count,
    ]),
    ["Urgent", "Verifications under 4 h left", d.urgent.verificationsDueSoon],
    ["Urgent", "High-priority reports", d.urgent.highPriorityReports],
    [
      "Urgent",
      "Suspensions ending within 24 h",
      d.urgent.suspensionsEndingSoon,
    ],
    ["Today (IST)", "Talent sign-ups", d.today.talentSignups],
    ["Today (IST)", "Company sign-ups", d.today.companySignups],
    ["Today (IST)", "New listings", d.today.listings],
    ["Today (IST)", "Applications", d.today.applications],
    ["Today (IST)", "Chat unlocks", d.today.unlocks],
    [
      "Target",
      "Monthly revenue target (INR)",
      d.revenueTargetPaise === null ? "" : rupees(d.revenueTargetPaise),
    ],
    ["Generated", "At", d.generatedAt],
  ];
  downloadCsv(`dashboard-${todayIst()}.csv`, toCsv(rows));
}

/** The oldest company verifications and newest high-priority reports, by name. */
function AttentionItems() {
  const { can } = useAdminPermissions();
  const showVerifications = can("verifications.review");
  const showReports = can("reports.resolve");
  const verifications = useVerificationQueue(
    "companies",
    { status: "PENDING", sort: "oldest" },
    showVerifications,
  );
  const p0 = useAdminReports({ sort: "newest", priority: 0 }, showReports);
  const p1 = useAdminReports({ sort: "newest", priority: 1 }, showReports);
  const companies = verifications.items.slice(0, 3);
  const urgent = [...p0.items, ...p1.items]
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
    .slice(0, 3);
  if (!companies.length && !urgent.length) return null;
  return (
    <div className="space-y-3 border-t border-border/70 px-4 py-3 text-sm">
      {showVerifications && companies.length > 0 && (
        <AttentionList
          title="Oldest company verifications"
          viewAll="/admin/verifications?type=companies"
          rows={companies.map((row) => {
            const id = "id" in row ? row.id : row.talentId;
            return {
              id,
              label: "companyName" in row ? row.companyName : "",
              meta: formatRelative(
                "submittedAt" in row ? row.submittedAt : row.consentedAt,
              ),
              href: `/admin/verifications/companies/${id}`,
            };
          })}
        />
      )}
      {showReports && urgent.length > 0 && (
        <AttentionList
          title="Newest high-priority reports"
          viewAll="/admin/reports?priority=0"
          rows={urgent.map((row) => ({
            id: row.id,
            label: row.targetLabel ?? humanize(row.reason),
            meta: `P${row.priority} · ${formatRelative(row.createdAt)}`,
            href: `/admin/reports/${row.id}`,
          }))}
        />
      )}
    </div>
  );
}

function AttentionList({
  title,
  viewAll,
  rows,
}: {
  title: string;
  viewAll: string;
  rows: { id: string; label: string; meta: string; href: string }[];
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <Link
          href={viewAll as Route}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          View all
        </Link>
      </div>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-2"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{row.label || "—"}</p>
              <p className="truncate text-xs text-muted-foreground">
                {row.meta}
              </p>
            </div>
            <Button size="sm" variant="outline" className="shrink-0" asChild>
              <Link href={row.href as Route}>Review</Link>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AdminDashboardPage() {
  const dashboard = useAdminDashboard();
  const { user } = useAuth();
  const { can } = useAdminPermissions();
  const health = useSystemHealth(can("audit.read"));
  const lookups = catalogLookups(useCatalog().data);

  return (
    <RequirePermission permission="dashboard.read">
      <QueryState query={dashboard} skeleton={<AdminDashboardSkeleton />}>
        {(d) => {
          const reports = d.openReportsByPriority;
          const attention: {
            label: string;
            value: number;
            href: string;
            tone?: "warning" | "danger";
            hint?: string;
          }[] = [
            {
              label: "Company verifications",
              value: d.pendingVerifications.companies,
              href: "/admin/verifications?type=companies",
              tone:
                d.slaBreaches > 0
                  ? "danger"
                  : d.pendingVerifications.companies > 0
                    ? "warning"
                    : undefined,
              hint:
                d.slaBreaches > 0
                  ? `${d.slaBreaches} older than 24 h`
                  : "Within SLA",
            },
            {
              label: "Talent KYC",
              value: d.pendingVerifications.kyc,
              href: "/admin/verifications?type=kyc",
              tone: d.pendingVerifications.kyc ? "warning" : undefined,
            },
            {
              label: "Minors (guardian consent)",
              value: d.pendingVerifications.minors,
              href: "/admin/verifications?type=minors",
              tone: d.pendingVerifications.minors ? "warning" : undefined,
            },
            {
              label: "Listings under review",
              value: d.listingsUnderReview,
              href: "/admin/listings",
              tone: d.listingsUnderReview ? "warning" : undefined,
            },
            {
              label: "Reports P0 (minor safety)",
              value: reports.P0 ?? 0,
              href: "/admin/reports?priority=0",
              tone: reports.P0 ? "danger" : undefined,
            },
            {
              label: "Reports P1",
              value: reports.P1 ?? 0,
              href: "/admin/reports?priority=1",
              tone: reports.P1 ? "warning" : undefined,
            },
            {
              label: "Reports P2",
              value: reports.P2 ?? 0,
              href: "/admin/reports?priority=2",
            },
            {
              label: "Flagged messages",
              value: d.flaggedMessages,
              href: "/admin/reports?source=AUTO_FLAG",
              tone: d.flaggedMessages ? "warning" : undefined,
            },
          ];
          const open = Object.values(reports).reduce((a, b) => a + b, 0);
          const pending =
            d.pendingVerifications.companies +
            d.pendingVerifications.kyc +
            d.pendingVerifications.minors;
          const verifiedShare = d.totals.companies
            ? `${d.totals.verifiedCompanies.toLocaleString("en-IN")} verified (${Math.round((d.totals.verifiedCompanies / d.totals.companies) * 100)}%)`
            : "0 verified";

          type KpiColor =
            | "indigo"
            | "sky"
            | "brand"
            | "emerald"
            | "amber"
            | "orange"
            | "rose";

          const KPI_TONES: Record<KpiColor, SlateTone> = {
            indigo: "accent",
            sky: "info",
            brand: "brand",
            emerald: "success",
            amber: "warning",
            orange: "warning",
            rose: "danger",
          };

          const kpis: {
            label: string;
            value: string | number;
            hint?: string;
            href?: string;
            icon: typeof Users;
            color: KpiColor;
          }[] = [
            {
              label: "Total talent",
              value: d.totals.talent.toLocaleString("en-IN"),
              hint: trendHint(d.trends.talent, "this month"),
              href: can("users.read") ? "/admin/users?type=TALENT" : undefined,
              icon: Users,
              color: "indigo",
            },
            {
              label: "Companies",
              value: d.totals.companies.toLocaleString("en-IN"),
              hint: `${verifiedShare} · ${trendHint(d.trends.companies, "this month")}`,
              href: can("users.read") ? "/admin/users?type=COMPANY" : undefined,
              icon: Building2,
              color: "sky",
            },
            {
              label: "Active campaigns",
              value: d.totals.activeCampaigns.toLocaleString("en-IN"),
              hint: `+${d.trends.campaignsThisWeek} this week`,
              href: can("listings.moderate")
                ? "/admin/listings?status=LIVE"
                : undefined,
              icon: Briefcase,
              color: "brand",
            },
            {
              label: "Revenue (month)",
              value: formatPaise(d.totals.revenueThisMonthPaise),
              hint: trendHint(
                d.trends.revenuePaise,
                "on last month",
                formatPaise,
              ),
              href: can("payments.manage") ? "/admin/payments" : undefined,
              icon: IndianRupee,
              color: "emerald",
            },
            {
              label: "Pending verifications",
              value: pending,
              hint:
                d.slaBreaches > 0
                  ? `${d.slaBreaches} past 24h SLA${d.urgent.verificationsDueSoon ? ` · ${d.urgent.verificationsDueSoon} due soon` : ""}`
                  : d.urgent.verificationsDueSoon > 0
                    ? `${d.urgent.verificationsDueSoon} urgent (under 4 h left)`
                    : "0 past 24h SLA",
              href: can("verifications.review")
                ? "/admin/verifications"
                : undefined,
              icon: Clock,
              color: "amber",
            },
            {
              label: "Open reports",
              value: open,
              hint: `${d.urgent.highPriorityReports} urgent`,
              href: can("reports.resolve") ? "/admin/reports" : undefined,
              icon: Flag,
              color: "orange",
            },
            {
              label: "Suspended",
              value: d.totals.suspendedAccounts.toLocaleString("en-IN"),
              hint: d.urgent.suspensionsEndingSoon
                ? `${d.urgent.suspensionsEndingSoon} ending within 24 h`
                : "Accounts restricted",
              href: can("users.read")
                ? "/admin/users?type=SUSPENDED"
                : undefined,
              icon: Ban,
              color: "rose",
            },
          ];

          const exportButton = (
            <Button
              size="sm"
              variant="outline"
              onClick={() => downloadReport(d)}
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
              Download report
            </Button>
          );

          return (
            <div className="space-y-5">
              <PageHeaderActions>{exportButton}</PageHeaderActions>
              <PageTitle
                eyebrow="Admin overview"
                title={`${greeting()}, ${user?.firstName ?? "there"}.`}
                description={`Operational queues and platform activity. Updated ${formatRelative(d.generatedAt)}.`}
                actions={<div className="lg:hidden">{exportButton}</div>}
              />

              {/* Studio Slate KPI cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
                {kpis.map((kpi, idx) => {
                  const Icon = kpi.icon;
                  return (
                    <SlateStatCard
                      key={kpi.label}
                      slate={`SLATE ${String(idx + 1).padStart(2, "0")}`}
                      label={kpi.label}
                      value={kpi.value}
                      hint={kpi.hint}
                      tone={KPI_TONES[kpi.color]}
                      icon={<Icon className="h-3.5 w-3.5" aria-hidden />}
                      href={kpi.href}
                    />
                  );
                })}
              </div>

              {health.data && health.data.alerts.length > 0 && (
                <AlertList alerts={health.data.alerts} limit={5} />
              )}

              <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_17rem]">
                <Section title="Needs attention" bodyClassName="p-0">
                  <ul className="divide-y divide-border/70">
                    {attention.map((item) => (
                      <li key={item.label}>
                        <Link
                          href={item.href as Route}
                          className="group flex items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-hover/60"
                        >
                          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
                            <span
                              className={
                                item.tone === "danger"
                                  ? "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-500 sm:mt-0"
                                  : item.tone === "warning"
                                    ? "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-500 sm:mt-0"
                                    : "mt-1.5 h-2 w-2 shrink-0 rounded-full bg-border-strong sm:mt-0"
                              }
                              aria-hidden
                            />
                            <div className="min-w-0">
                              <span className="block truncate font-medium text-foreground sm:inline">
                                {item.label}
                              </span>
                              {item.hint && (
                                <span className="block truncate text-xs text-muted-foreground sm:ml-1.5 sm:inline">
                                  <span className="hidden sm:inline">· </span>
                                  {item.hint}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className={
                                item.value > 0 && item.tone === "danger"
                                  ? "rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-red-600"
                                  : item.value > 0 && item.tone === "warning"
                                    ? "rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-amber-700 dark:text-amber-400"
                                    : "text-sm font-semibold tabular-nums text-muted-foreground"
                              }
                            >
                              {item.value}
                            </span>
                            <ArrowUpRight
                              className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                              aria-hidden
                            />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <AttentionItems />
                </Section>

                <Section
                  title="Latest signups"
                  actions={
                    can("users.read") ? (
                      <Link
                        href="/admin/users"
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        All users
                      </Link>
                    ) : null
                  }
                >
                  {d.latestSignups.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No sign-ups yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-border text-sm">
                      {d.latestSignups.map((m) => (
                        <li
                          key={m.id}
                          className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-2"
                        >
                          <Link
                            href={`/admin/users/${m.id}` as Route}
                            className="min-w-0 flex-1 truncate font-medium hover:underline"
                          >
                            {m.name}
                          </Link>
                          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground sm:justify-end">
                            <span className="truncate">
                              {m.minor
                                ? "Minor talent"
                                : humanize(m.accountType ?? "")}
                              {m.cityId !== null &&
                                ` · ${lookups.city(m.cityId)}`}
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {formatRelative(m.createdAt)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>

                <Section
                  title="Today (IST)"
                  className="lg:col-span-2 xl:col-span-1"
                >
                  <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-1">
                    {[
                      {
                        label: "Talent sign-ups",
                        value: d.today.talentSignups,
                      },
                      {
                        label: "Company sign-ups",
                        value: d.today.companySignups,
                      },
                      { label: "New listings", value: d.today.listings },
                      { label: "Applications", value: d.today.applications },
                      { label: "Chat unlocks", value: d.today.unlocks },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between rounded-lg border border-border/80 bg-surface-raised/50 px-3 py-2.5"
                      >
                        <dt className="text-xs text-muted-foreground">
                          {row.label}
                        </dt>
                        <dd className="text-base font-semibold tabular-nums text-foreground">
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </Section>
              </div>

              {can("analytics.read") && (
                <DashboardCharts targetPaise={d.revenueTargetPaise} />
              )}
            </div>
          );
        }}
      </QueryState>
    </RequirePermission>
  );
}
