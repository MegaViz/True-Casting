"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { InvitationsSection } from "@/app/(app)/(talent)/home/applications/components/invitations-section";
import { ApplicationDetailDrawer } from "@/app/(app)/(talent)/home/components/application-detail-drawer";
import { OpportunityDrawer } from "@/app/(app)/(talent)/home/components/opportunity-drawer";
import { PageTitle } from "@/components/common/page-parts";
import { ApplicationsListSkeleton } from "@/components/common/skeletons";
import { SlateStatCard } from "@/components/common/slate-stat-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ArrowRight } from "@/components/ui/icons";
import { NameAvatar } from "@/components/ui/name-avatar";
import { ErrorPanel } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { formatDate, formatPaise, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMyApplications } from "@/services/talent-me";

type FilterTab = "ALL" | "ACTIVE" | "SHORTLISTED" | "SELECTED" | "CLOSED";

export default function ApplicationsPage() {
  const query = useMyApplications();
  const [tab, setTab] = useState<FilterTab>("ALL");
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(
    null,
  );

  const items = query.items;

  const counts = useMemo(() => {
    const active = items.filter((a) => a.status === "APPLIED").length;
    const shortlisted = items.filter((a) => a.status === "SHORTLISTED").length;
    const selected = items.filter((a) => a.status === "SELECTED").length;
    const closed = items.filter(
      (a) => a.status === "DECLINED" || a.status === "WITHDRAWN",
    ).length;
    return { total: items.length, active, shortlisted, selected, closed };
  }, [items]);

  const filtered = useMemo(() => {
    if (tab === "ALL") return items;
    if (tab === "ACTIVE") return items.filter((a) => a.status === "APPLIED");
    if (tab === "SHORTLISTED") {
      return items.filter((a) => a.status === "SHORTLISTED");
    }
    if (tab === "SELECTED") return items.filter((a) => a.status === "SELECTED");
    return items.filter(
      (a) => a.status === "DECLINED" || a.status === "WITHDRAWN",
    );
  }, [items, tab]);

  return (
    <div className="space-y-5">
      <PageTitle
        eyebrow="My work"
        title="Applications"
        description="Track your pitches, shortlists, and final selections."
        actions={
          <Button size="sm" variant="outline" asChild>
            <Link href="/home/opportunities">
              Browse opportunities
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        }
      />

      <InvitationsSection />

      {/* Clapperboard / Broadcast Slate Summary Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {(
          [
            {
              key: "ALL",
              slate: "SLATE 01",
              tag: "ALL",
              label: "Total",
              hint: "Submitted pitches",
              count: counts.total,
              tone: "brand",
            },
            {
              key: "ACTIVE",
              slate: "SLATE 02",
              tag: "IN REVIEW",
              label: "Active",
              hint: "Awaiting response",
              count: counts.active,
              tone: "info",
            },
            {
              key: "SHORTLISTED",
              slate: "SLATE 03",
              tag: "CALLBACK",
              label: "Shortlisted",
              hint: "In consideration",
              count: counts.shortlisted,
              tone: "warning",
            },
            {
              key: "SELECTED",
              slate: "SLATE 04",
              tag: "BOOKED",
              label: "Selected",
              hint: "Confirmed roles",
              count: counts.selected,
              tone: "success",
            },
          ] as const
        ).map((stat) => {
          const ratio =
            stat.key === "ALL"
              ? stat.count > 0
                ? 1
                : 0
              : counts.total > 0
                ? stat.count / counts.total
                : 0;

          return (
            <SlateStatCard
              key={stat.key}
              slate={stat.slate}
              tag={stat.tag}
              label={stat.label}
              value={stat.count}
              hint={stat.hint}
              tone={stat.tone}
              active={tab === stat.key}
              meterRatio={ratio}
              onClick={() => setTab(stat.key)}
            />
          );
        })}
      </div>

      {/* Editorial Underlined Tabs */}
      <div
        role="tablist"
        aria-label="Filter applications"
        className="flex max-w-full min-w-0 items-center justify-between gap-x-1 overflow-x-auto border-b border-border sm:justify-start sm:gap-6"
      >
        {(
          [
            { key: "ALL", label: "All", count: counts.total },
            { key: "ACTIVE", label: "Active", count: counts.active },
            {
              key: "SHORTLISTED",
              label: "Shortlisted",
              count: counts.shortlisted,
            },
            { key: "SELECTED", label: "Selected", count: counts.selected },
            { key: "CLOSED", label: "Closed", count: counts.closed },
          ] as { key: FilterTab; label: string; count: number }[]
        ).map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.key)}
              className={cn(
                "relative inline-flex min-h-12 min-w-[44px] shrink-0 items-center justify-center gap-1 px-0.5 pb-2.5 text-[11px] whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-w-0 sm:gap-1.5 sm:px-0 sm:text-xs",
                active
                  ? "font-semibold text-foreground"
                  : "font-medium text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{item.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                  active
                    ? "bg-brand/10 text-brand font-semibold"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {item.count}
              </span>
              {active && (
                <span
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-brand"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* List */}
      {query.isLoading ? (
        <ApplicationsListSkeleton />
      ) : query.error ? (
        <ErrorPanel error={query.error} onRetry={() => query.refetch()} />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            illustration="inbox"
            title={
              tab === "ALL"
                ? "No applications yet"
                : "No applications in this status"
            }
            description={
              tab === "ALL"
                ? "Apply to brand collabs or casting calls to start tracking progress here."
                : "Switch tabs or explore new opportunities."
            }
            action={
              tab === "ALL" ? (
                <Button size="sm" asChild>
                  <Link href="/home/opportunities">Explore opportunities</Link>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setTab("ALL")}
                >
                  Show all applications
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {filtered.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => setSelectedAppId(app.id)}
                className="flex w-full flex-col gap-3 px-4 py-4 text-left transition-colors hover:bg-surface-raised/60 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <NameAvatar name={app.listing.companyName} size="md" />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Pill tone="brand">
                        {app.listing.type === "COLLAB"
                          ? "Brand Collab"
                          : "Casting Call"}
                      </Pill>
                      <span className="text-xs text-muted-foreground">
                        {app.listing.companyName}
                      </span>
                    </div>
                    <p className="truncate font-display text-sm font-semibold text-foreground">
                      {app.listing.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Applied {formatRelative(app.createdAt)} ·{" "}
                      {formatDate(app.createdAt)}
                      {app.quotePaise !== null
                        ? ` · Quote ${formatPaise(app.agreedPaise ?? app.quotePaise)}`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                  <StatusBadge
                    status={
                      app.status === "APPLIED" && app.reviewedAt
                        ? "IN_REVIEW"
                        : app.status
                    }
                    label={
                      app.status === "DECLINED"
                        ? "Not selected"
                        : app.status === "APPLIED" && app.reviewedAt
                          ? "In review"
                          : undefined
                    }
                  />
                  <ArrowRight
                    className="h-4 w-4 text-muted-foreground"
                    aria-hidden
                  />
                </div>
              </button>
            ))}
          </div>

          {query.hasNextPage && (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                loading={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}
              >
                Load more
              </Button>
            </div>
          )}
        </div>
      )}

      <ApplicationDetailDrawer
        applicationId={selectedAppId}
        open={Boolean(selectedAppId)}
        onOpenChange={(open) => {
          if (!open) setSelectedAppId(null);
        }}
        onOpenListing={(listingId) => {
          setSelectedAppId(null);
          setSelectedListingId(listingId);
        }}
      />

      <OpportunityDrawer
        listingId={selectedListingId}
        open={Boolean(selectedListingId)}
        onOpenChange={(open) => {
          if (!open) setSelectedListingId(null);
        }}
        onOpenApplication={(appId) => {
          setSelectedListingId(null);
          setSelectedAppId(appId);
        }}
      />
    </div>
  );
}
