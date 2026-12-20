"use client";

/** Dashboard blocks: live pipeline, recent activity and recommended talent. */
import type { Route } from "next";
import Link from "next/link";
import { AddToShortlist } from "@/app/(app)/(company)/company/components/add-to-shortlist";
import { Section } from "@/components/common/page-parts";
import { CompactListSkeleton } from "@/components/common/skeletons";
import { VerifiedTick } from "@/components/common/verified-tick";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ArrowUpRight } from "@/components/ui/icons";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { ErrorPanel } from "@/components/ui/query-state";
import { Pill } from "@/components/ui/status-badge";
import { formatCount, formatRelative } from "@/lib/format";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { useCompanyActivity, useCompanyDashboard } from "@/services/company";
import { useTalentSearch } from "@/services/talent";

const LINK =
  "inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground";
const ACTIVITY_PATH = {
  LISTING: "listings",
  UNLOCK: "chat",
  APPLICATION: "applications",
} as const;

export function RecentActivity() {
  const list = useCompanyActivity();
  const items = list.data?.items ?? [];
  return (
    <Section title="Recent activity" bodyClassName="p-3">
      {list.isLoading ? (
        <CompactListSkeleton rows={5} />
      ) : list.error && items.length === 0 ? (
        <ErrorPanel error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          compact
          illustration="inbox"
          title="Nothing yet"
          description="Applications, posts and conversation unlocks appear here."
        />
      ) : (
        <ul className="divide-y divide-border/70">
          {items.slice(0, 6).map((item) => (
            <li key={item.id}>
              <Link
                href={
                  `/company/${ACTIVITY_PATH[item.kind]}/${item.targetId}` as Route
                }
                className="flex items-start justify-between gap-2.5 rounded-md px-1.5 py-2 text-xs transition-colors hover:bg-hover"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">
                    {item.kind === "LISTING"
                      ? "Post submitted for review"
                      : item.kind === "UNLOCK"
                        ? "Conversation unlocked"
                        : `Application ${item.status?.toLowerCase().replaceAll("_", " ") ?? "updated"}`}
                  </span>
                  <span className="line-clamp-1 text-[11px] text-muted-foreground">
                    {[item.actorName, item.title].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                  {formatRelative(item.at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Newest live post: Applied, Reviewed, Shortlisted, Selected and days left (WC-6, WC-18). */
export function LivePipeline() {
  const dashboard = useCompanyDashboard();
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const live = dashboard.data?.liveListing;
  const daysLeft = live?.applyBy
    ? Math.max(
        0,
        Math.ceil((Date.parse(live.applyBy) - Date.now()) / 86_400_000),
      )
    : null;
  const totalApplied = live ? Math.max(live.applied, 1) : 1;

  return (
    <Section
      title="Live campaign"
      actions={
        live ? (
          <Link
            href={`/company/listings/${live.id}/applicants` as Route}
            className={LINK}
          >
            View pipeline
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        ) : null
      }
    >
      {dashboard.isLoading ? (
        <CompactListSkeleton rows={3} />
      ) : dashboard.error ? (
        <ErrorPanel
          error={dashboard.error}
          onRetry={() => dashboard.refetch()}
        />
      ) : !live ? (
        <EmptyState
          compact
          illustration="projects"
          title="No live post"
          description="Once a post is approved, its applicant pipeline shows here."
        />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <Link
                href={`/company/listings/${live.id}` as Route}
                className="block truncate font-display text-base font-semibold text-foreground hover:underline"
              >
                {live.title}
              </Link>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {[
                  live.cityIds.map((id) => look.city(id)).join(", ") || null,
                  daysLeft === null
                    ? null
                    : daysLeft === 0
                      ? "Closes today"
                      : `Closes in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {live.newSinceYesterday > 0 && (
              <Pill tone="brand">+{live.newSinceYesterday} today</Pill>
            )}
          </div>
          <dl className="grid grid-cols-4 gap-2 text-center">
            {(
              [
                ["Applied", live.applied, "bg-blue-500"],
                ["Reviewed", live.reviewed, "bg-amber-500"],
                ["Shortlisted", live.shortlisted, "bg-brand"],
                ["Selected", live.selected, "bg-emerald-500"],
              ] as const
            ).map(([label, value, barClass]) => {
              const pct = Math.min(
                100,
                Math.round((value / totalApplied) * 100),
              );
              return (
                <div
                  key={label}
                  className="rounded-lg border border-border/80 bg-surface-raised/50 px-2 py-2"
                >
                  <dd className="font-display text-lg font-bold tabular-nums text-foreground">
                    {value}
                  </dd>
                  <dt className="text-[11px] font-medium text-muted-foreground">
                    {label}
                  </dt>
                  <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${barClass}`}
                      style={{ width: `${value > 0 ? Math.max(12, pct) : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </dl>
          <div className="flex items-center gap-2">
            <Button size="sm" className="flex-1" asChild>
              <Link href={`/company/listings/${live.id}/applicants` as Route}>
                Review applicants
              </Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/company/listings/${live.id}` as Route}>
                Overview
              </Link>
            </Button>
          </div>
        </div>
      )}
    </Section>
  );
}

export function RecommendedTalent() {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const talent = useTalentSearch({ sort: "relevance", kycApproved: "true" });
  return (
    <Section
      title="Recommended talent"
      actions={
        <Link href="/company/talent" className={LINK}>
          Explore all
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      }
      bodyClassName="p-3"
    >
      {talent.isLoading ? (
        <CompactListSkeleton rows={4} showAvatar />
      ) : talent.error && talent.items.length === 0 ? (
        <ErrorPanel error={talent.error} onRetry={() => talent.refetch()} />
      ) : talent.items.length === 0 ? (
        <EmptyState compact illustration="people" title="No talent yet" />
      ) : (
        <ul className="divide-y divide-border/70">
          {talent.items.slice(0, 4).map((item) => {
            const name = item.stageName || item.displayName;
            return (
              <li
                key={item.id}
                className="flex items-center gap-2.5 py-2 first:pt-0 last:pb-0"
              >
                {item.profilePhoto?.url ? (
                  <MediaPreview
                    media={item.profilePhoto}
                    variant="w320"
                    className="h-9 w-9 shrink-0 rounded-full"
                  />
                ) : (
                  <NameAvatar name={name} size="sm" />
                )}
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/company/talent/${item.id}` as Route}
                    className="flex items-center gap-1 text-sm font-medium text-foreground hover:underline"
                  >
                    <span className="truncate">{name}</span>
                    {item.kycVerified && <VerifiedTick />}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">
                    {[
                      item.categoryCodes.map(look.category)[0],
                      look.city(item.cityId),
                      `${formatCount(item.followersTotal)} followers`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <AddToShortlist talentId={item.id} />
                  <Button size="sm" variant="ghost" asChild>
                    <Link
                      href={`/company/talent/${item.id}` as Route}
                      aria-label={`View profile of ${name}`}
                    >
                      Profile
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
