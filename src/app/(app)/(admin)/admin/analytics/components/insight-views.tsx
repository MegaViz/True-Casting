"use client";

/**
 * Leadership insight views: engagement, retention, funnels, marketplace,
 * revenue, adoption and operations. Figures come from `/admin/insights/*`.
 */
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  CohortTable,
  count,
  FigureTable,
  FunnelSteps,
  hours,
  percent,
} from "@/app/(app)/(admin)/admin/analytics/components/insight-parts";
import { LineChart } from "@/app/(app)/(admin)/admin/components/line-chart";
import { changeLabel } from "@/app/(app)/(admin)/admin/utils/analytics";
import { Section, StatCard } from "@/components/common/page-parts";
import { AnalyticsPageSkeleton } from "@/components/common/skeletons";
import { QueryState } from "@/components/ui/query-state";
import { Pill } from "@/components/ui/status-badge";
import {
  formatDate,
  formatPaise,
  formatRelative,
  humanize,
} from "@/lib/format";
import { catalogLookups, useCatalog } from "@/services/catalog";
import {
  type Insights,
  type InsightView,
  useInsight,
} from "@/services/platform";

const Tiles = ({ children }: { children: ReactNode }) => (
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
);
const Columns = ({ children }: { children: ReactNode }) => (
  <div className="grid items-start gap-4 lg:grid-cols-2">{children}</div>
);

function TrackingNote({ since }: { since: string | null }) {
  return (
    <p
      role="note"
      className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground"
    >
      {since
        ? `Activity is measured from ${formatDate(since)}. Earlier usage was not recorded and is not estimated.`
        : "No activity has been recorded yet. Figures appear as members open the apps."}
    </p>
  );
}

function Engagement({ data }: { data: Insights["engagement"] }) {
  const segments = [
    ["Everyone", data.all],
    ["Talent", data.talent],
    ["Companies", data.company],
  ] as const;
  return (
    <>
      <TrackingNote since={data.trackingSince} />
      <Tiles>
        <StatCard
          label="Active today"
          value={count(data.all.dau)}
          hint={`${count(data.all.averageDaily)} on an average day`}
        />
        <StatCard
          label="Active, last 7 days"
          value={count(data.all.wau)}
          hint={changeLabel(data.all.wau, data.all.wauPrevious)}
        />
        <StatCard
          label="Active, last 30 days"
          value={count(data.all.mau)}
          hint={changeLabel(data.all.mau, data.all.mauPrevious)}
        />
        <StatCard
          label="Stickiness"
          value={percent(data.all.percent)}
          hint="Average daily actives as a share of monthly actives"
        />
      </Tiles>
      <Columns>
        <Section>
          <LineChart
            title="Active members per day"
            labels={data.daily.map((d) => d.day)}
            series={[
              { name: "Talent", values: data.daily.map((d) => d.talent) },
              {
                name: "Companies",
                values: data.daily.map((d) => d.company),
                dashed: true,
              },
            ]}
            showTotals={false}
          />
        </Section>
        <Section title="By audience">
          <FigureTable
            caption="Active members by audience"
            columns={[
              "Audience",
              "Day",
              "Week",
              "Month",
              "Stickiness",
              "Lapsed",
            ]}
            rows={segments.map(([name, a]) => ({
              key: name,
              cells: [
                name,
                count(a.dau),
                count(a.wau),
                count(a.mau),
                percent(a.percent),
                count(a.lapsed),
              ],
            }))}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Lapsed: active 31 to 60 days ago and not since.
          </p>
        </Section>
        <Section
          title="Last seen"
          description="Every account that is not blocked or deleted."
        >
          <FigureTable
            caption="Accounts by last activity"
            columns={["Audience", "7 days", "8–30", "31–90", "90+", "Never"]}
            rows={data.lastSeen.map((r) => ({
              key: r.audience,
              cells: [
                humanize(r.audience),
                count(r.d7),
                count(r.d30),
                count(r.d90),
                count(r.older),
                count(r.never),
              ],
            }))}
          />
        </Section>
        <Section title="Where they use it">
          <FigureTable
            caption="Active members by client"
            columns={["Client", "Members"]}
            rows={data.clients.map((r) => ({
              key: r.client,
              cells: [humanize(r.client), count(r.members)],
            }))}
          />
        </Section>
        <Section
          title="App versions"
          description="Devices active in the last 30 days."
        >
          <FigureTable
            caption="Devices by platform and version"
            columns={["Version", "Devices", "Push on"]}
            rows={data.devices.map((r) => ({
              key: `${r.platform}${r.version}`,
              cells: [
                `${humanize(r.platform)} ${r.version}`,
                count(r.devices),
                count(r.push),
              ],
            }))}
            empty="No devices registered."
          />
        </Section>
      </Columns>
    </>
  );
}

function Retention({ data }: { data: Insights["retention"] }) {
  return (
    <>
      <TrackingNote since={data.trackingSince} />
      <CohortTable title="Talent" rows={data.talent} weeks={data.weeks} />
      <CohortTable title="Companies" rows={data.company} weeks={data.weeks} />
    </>
  );
}

function Funnels({ data }: { data: Insights["funnels"] }) {
  return (
    <>
      <Columns>
        <Section
          title="Talent activation"
          description="Members who signed up in this period, and how far they have come."
        >
          <FunnelSteps steps={data.talent} />
        </Section>
        <Section
          title="Company activation"
          description="Companies that signed up in this period, and how far they have come."
        >
          <FunnelSteps steps={data.company} />
        </Section>
      </Columns>
      <Columns>
        <Section
          title="Where onboarding stops"
          description="Active accounts that have not finished; stuck means more than 7 days."
        >
          <FigureTable
            caption="Unfinished onboarding by step"
            columns={["Step", "Members", "Stuck"]}
            rows={data.unfinished.map((r) => ({
              key: `${r.audience}${r.step}`,
              cells: [
                `${humanize(r.audience)}: ${humanize(r.step)}`,
                count(r.members),
                count(r.stuck),
              ],
            }))}
            empty="Everyone has finished onboarding."
          />
        </Section>
        <Section
          title="Phone codes"
          description="A code that never verifies is a lost sign-in and a paid SMS."
        >
          <FigureTable
            caption="One-time codes"
            columns={["Codes", "Count"]}
            rows={[
              { key: "r", cells: ["Requested", count(data.otp.requested)] },
              { key: "v", cells: ["Verified", count(data.otp.verified)] },
              { key: "f", cells: ["Wrong entries", count(data.otp.failed)] },
              { key: "s", cells: ["Success", percent(data.otp.successRate)] },
            ]}
          />
        </Section>
      </Columns>
    </>
  );
}

function Marketplace({ data }: { data: Insights["marketplace"] }) {
  const look = catalogLookups(useCatalog().data);
  return (
    <>
      <Tiles>
        <StatCard
          label="Agreed deal value"
          value={formatPaise(data.deals.valuePaise)}
          hint={`${count(data.deals.confirmed)} confirmed · ${changeLabel(data.deals.valuePaise, data.deals.previousValuePaise)}`}
        />
        <StatCard
          label="Applications opened by companies"
          value={percent(data.applications.openedRate)}
          hint={`Median wait ${hours(data.applications.medianHoursToOpen)}`}
        />
        <StatCard
          label="Unlocked chats that got a reply"
          value={percent(data.chat.replyRate)}
          hint={`${count(data.chat.unlocked)} unlocked · ${percent(data.chat.refundRate)} refunded`}
        />
        <StatCard
          label="Invitations accepted"
          value={percent(data.invitations.acceptRate)}
          hint={`${count(data.invitations.sent)} sent`}
        />
      </Tiles>
      <Section
        title="Posts published in this period"
        description={`${count(data.views)} views by talent across all posts.`}
      >
        <FigureTable
          caption="Post outcomes by type"
          columns={[
            "Type",
            "Published",
            "With applicants",
            "Filled",
            "Applicants per post",
            "First applicant after",
          ]}
          rows={data.posts.map((r) => ({
            key: r.type,
            cells: [
              r.type === "COLLAB" ? "Brand Collab" : "Casting Call",
              count(r.published),
              `${count(r.withApplicants)} (${percent(r.withApplicantsRate)})`,
              `${count(r.filled)} (${percent(r.fillRate)})`,
              r.applicationsPerPost,
              hours(r.medianHoursToFirstApplicant),
            ],
          }))}
        />
      </Section>
      <Columns>
        <Section
          title="Supply and demand by category"
          description="Visible talent against live posts; a high ratio means too few posts."
        >
          <FigureTable
            caption="Talent and posts per category"
            columns={[
              "Category",
              "Talent",
              "Live posts",
              "Per post",
              "Applied",
            ]}
            rows={data.categories.map((r) => ({
              key: r.code,
              cells: [
                look.category(r.code),
                count(r.talent),
                count(r.posts),
                r.posts ? Math.round(r.talent / r.posts) : "No posts",
                count(r.applications),
              ],
            }))}
          />
        </Section>
        <Section
          title="Live posts nobody applied to"
          description="Live for more than 7 days. Feature them, or help the company rewrite them."
        >
          {data.staleLivePosts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Every live post has applicants.
            </p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {data.staleLivePosts.map((post) => (
                <li
                  key={post.id}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <Link
                    href={`/admin/listings/${post.id}` as Route}
                    className="min-w-0 truncate hover:underline"
                  >
                    {post.title || "Untitled"}{" "}
                    <span className="text-muted-foreground">
                      {post.company}
                    </span>
                  </Link>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatDate(post.publishedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Application outcomes">
          <FigureTable
            caption="Application outcomes"
            columns={["Outcome", "Share"]}
            rows={[
              {
                key: "d",
                cells: ["Decided", percent(data.applications.decidedRate)],
              },
              {
                key: "s",
                cells: ["Selected", percent(data.applications.selectedRate)],
              },
              {
                key: "w",
                cells: [
                  "Withdrawn by talent",
                  percent(data.applications.withdrawnRate),
                ],
              },
              {
                key: "n",
                cells: [
                  `Negotiations accepted (${count(data.deals.negotiations)} asked)`,
                  percent(data.deals.negotiationAcceptRate),
                ],
              },
            ]}
          />
        </Section>
        <Section title="Invitations">
          <FigureTable
            caption="Invitations by status"
            columns={["Status", "Invitations"]}
            rows={data.invitations.byStatus.map((r) => ({
              key: r.status,
              cells: [humanize(r.status), count(r.count)],
            }))}
          />
        </Section>
      </Columns>
    </>
  );
}

function Revenue({ data }: { data: Insights["revenue"] }) {
  const s = data.subscriptions;
  return (
    <>
      <Tiles>
        <StatCard
          label="Net revenue"
          value={formatPaise(data.netPaise)}
          hint={changeLabel(data.netPaise, data.previousNetPaise)}
        />
        <StatCard
          label="Monthly recurring revenue"
          value={formatPaise(s.mrrPaise)}
          hint={`${count(s.active)} active · ${percent(s.churnRate)} churned`}
        />
        <StatCard
          label="Paying companies"
          value={count(data.customers.payers)}
          hint={`${count(data.customers.firstTime)} first time · ${count(data.customers.repeat)} repeat`}
        />
        <StatCard
          label="Checkout success"
          value={percent(data.checkout.successRate)}
          hint={`${count(data.checkout.failed)} failed · ${count(data.checkout.abandoned)} abandoned`}
          tone={
            data.checkout.successRate !== null &&
            data.checkout.attempts >= 5 &&
            data.checkout.successRate < 80
              ? "warning"
              : undefined
          }
        />
        <StatCard
          label="Net revenue per payer"
          value={formatPaise(data.customers.netPerPayerPaise)}
        />
        <StatCard
          label="Verified companies that ever paid"
          value={percent(data.customers.paidConversion)}
        />
        <StatCard
          label="Refunded"
          value={formatPaise(data.refundedPaise)}
          hint={`${percent(data.refundRate)} of sales`}
        />
        <StatCard
          label="Credits not yet spent"
          value={count(data.credits.outstanding)}
          hint="Service still owed to companies"
        />
      </Tiles>
      <p className="text-xs text-muted-foreground">
        Net excludes GST and refunds. Collected including GST:{" "}
        {formatPaise(data.grossPaise)}. Money counts on the day it was received.
      </p>
      <Columns>
        <Section title="What companies buy">
          <FigureTable
            caption="Revenue by product and channel"
            columns={["Product", "Orders", "Net"]}
            rows={data.byKind.map((r) => ({
              key: `${r.kind}${r.channel}`,
              cells: [
                `${humanize(r.kind)} · ${humanize(r.channel)}`,
                count(r.orders),
                formatPaise(r.net),
              ],
            }))}
          />
        </Section>
        <Section title="Subscriptions">
          <FigureTable
            caption="Subscription movement"
            columns={["Subscriptions", "Count"]}
            rows={(
              [
                ["Active", s.active],
                ["Past due", s.pastDue],
                ["Cancelling at period end", s.cancelling],
                ["Started in this period", s.started],
                ["Ended in this period", s.ended],
              ] as const
            ).map(([label, value]) => ({
              key: label,
              cells: [label, count(value)],
            }))}
          />
        </Section>
        <Section title="Top companies">
          <FigureTable
            caption="Companies by net revenue"
            columns={["Company", "Net", "Orders", "Credits left", "Last paid"]}
            rows={data.topCompanies.map((r) => ({
              key: r.memberId,
              cells: [
                <Link
                  key="link"
                  href={`/admin/users/${r.memberId}` as Route}
                  className="hover:underline"
                >
                  {r.company}
                </Link>,
                formatPaise(r.netPaise),
                count(r.orders),
                count(r.creditBalance),
                formatRelative(r.lastPaidAt),
              ],
            }))}
          />
        </Section>
        <Section title="Why payments fail">
          <FigureTable
            caption="Payment failure reasons"
            columns={["Reason", "Orders"]}
            rows={data.checkout.failureReasons.map((r) => ({
              key: r.reason,
              cells: [r.reason, count(r.orders)],
            }))}
            empty="No failed payments in this period."
          />
        </Section>
        <Section title="Credit movements">
          <FigureTable
            caption="Credits by reason"
            columns={["Reason", "Credits"]}
            rows={data.credits.byReason.map((r) => ({
              key: r.reason,
              cells: [
                humanize(r.reason),
                `${r.credits > 0 ? "+" : ""}${count(r.credits)}`,
              ],
            }))}
          />
        </Section>
      </Columns>
    </>
  );
}

const AUDIENCE = {
  TALENT: "Talent features",
  COMPANY: "Company features",
  BOTH: "Shared features",
} as const;

function Adoption({ data }: { data: Insights["adoption"] }) {
  return (
    <>
      {(["TALENT", "COMPANY", "BOTH"] as const).map((audience) => (
        <Section
          key={audience}
          title={AUDIENCE[audience]}
          description={`Share of ${count(data.base[audience])} active ${audience === "COMPANY" ? "companies" : "accounts"} that used each feature at least once.`}
        >
          <FigureTable
            caption={AUDIENCE[audience]}
            columns={["Feature", "Adoption", "Users", "Change"]}
            rows={data.features
              .filter((f) => f.audience === audience)
              .toSorted((a, b) => b.users - a.users)
              .map((f) => ({
                key: f.key,
                cells: [
                  <span key="name" className="flex items-center gap-2">
                    {humanize(f.key)}
                    {f.users === 0 && <Pill tone="warning">Unused</Pill>}
                  </span>,
                  percent(f.adoption),
                  count(f.users),
                  changeLabel(f.users, f.previous),
                ],
              }))}
          />
        </Section>
      ))}
    </>
  );
}

const QUEUE_LABELS: Record<string, string> = {
  companies: "Company verification",
  kyc: "Talent identity",
  minors: "Minors and guardians",
  representatives: "Representative ID",
  posts: "Post review",
  reports: "Reports",
  support: "Support",
};

function Operations({ data }: { data: Insights["operations"] }) {
  return (
    <>
      <Section
        title="Review queues"
        description="On time means within 24 hours. Oldest is how long the first item in the backlog has waited."
      >
        <FigureTable
          caption="Review queues"
          columns={[
            "Queue",
            "Backlog",
            "Oldest",
            "Closed",
            "On time",
            "Median",
            "Slowest 10%",
            "Rejected",
          ]}
          rows={data.queues.map((q) => ({
            key: q.queue,
            cells: [
              QUEUE_LABELS[q.queue] ?? humanize(q.queue),
              count(q.backlog),
              hours(q.oldestHours),
              count(q.closed),
              percent(q.onTimeRate),
              hours(q.medianHours),
              hours(q.p90Hours),
              percent(q.rejectedRate),
            ],
          }))}
        />
      </Section>
      <Columns>
        <Section title="Support">
          <FigureTable
            caption="Support"
            columns={["Support", "Value"]}
            rows={[
              { key: "o", cells: ["Opened", count(data.support.opened)] },
              {
                key: "a",
                cells: [
                  "Answered by staff",
                  percent(data.support.answeredRate),
                ],
              },
              {
                key: "f",
                cells: [
                  "Median first reply",
                  hours(data.support.medianFirstReplyHours),
                ],
              },
            ]}
          />
        </Section>
        <Section title="Trust and safety">
          <FigureTable
            caption="Trust and safety"
            columns={["Signal", "Count"]}
            rows={Object.entries(data.safety).map(([key, value]) => ({
              key,
              cells: [humanize(key), count(value)],
            }))}
          />
        </Section>
        <Section title="Why members report">
          <FigureTable
            caption="Report reasons"
            columns={["Reason", "Reports"]}
            rows={data.reportReasons.map((r) => ({
              key: r.reason,
              cells: [humanize(r.reason), count(r.count)],
            }))}
          />
        </Section>
      </Columns>
      <Section
        title="Staff activity"
        description="From the audit log. Personal data views are listed so unusual access stands out."
      >
        <FigureTable
          caption="Staff activity"
          columns={[
            "Staff member",
            "Decisions",
            "Support",
            "Data views",
            "Platform changes",
            "Last action",
          ]}
          rows={data.staff.map((s) => ({
            key: s.id,
            cells: [
              <Link
                key="link"
                href={`/admin/audit?actorId=${s.id}` as Route}
                className="hover:underline"
              >
                {s.name} <span className="text-muted-foreground">{s.role}</span>
              </Link>,
              count(s.decisions),
              count(s.support),
              count(s.views),
              count(s.changes),
              formatRelative(s.lastAt),
            ],
          }))}
        />
      </Section>
    </>
  );
}

const VIEWS: {
  [V in InsightView]: (props: { data: Insights[V] }) => ReactNode;
} = {
  engagement: Engagement,
  retention: Retention,
  funnels: Funnels,
  marketplace: Marketplace,
  revenue: Revenue,
  adoption: Adoption,
  operations: Operations,
};

export function InsightPanel({
  view,
  days,
}: {
  view: InsightView;
  days: number;
}) {
  const query = useInsight(view, days);
  const View = VIEWS[view] as (props: { data: unknown }) => ReactNode;
  return (
    <QueryState query={query} skeleton={<AnalyticsPageSkeleton />}>
      {(data) => (
        <div className="space-y-4">
          <View data={data} />
          <p className="text-xs text-muted-foreground">
            Updated {formatRelative(data.generatedAt)}. Figures refresh every 5
            minutes; days are IST.
          </p>
        </div>
      )}
    </QueryState>
  );
}
