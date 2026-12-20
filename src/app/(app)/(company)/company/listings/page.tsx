"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { CampaignCard } from "@/app/(app)/(company)/company/components/campaign-card";

const CreateCampaignDrawer = dynamic(
  () =>
    import(
      "@/app/(app)/(company)/company/components/create-campaign-drawer"
    ).then((mod) => mod.CreateCampaignDrawer),
  { ssr: false },
);

const CampaignDetailDrawer = dynamic(
  () =>
    import(
      "@/app/(app)/(company)/company/components/campaign-detail-drawer"
    ).then((mod) => mod.CampaignDetailDrawer),
  { ssr: false },
);

import { PageTitle } from "@/components/common/page-parts";
import { FeedListSkeleton } from "@/components/common/skeletons";
import { SlateStatCard } from "@/components/common/slate-stat-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Plus } from "@/components/ui/icons";
import { ErrorPanel } from "@/components/ui/query-state";
import { cn } from "@/lib/utils";
import { useMyListings } from "@/services/listings";

type CampaignTab =
  | "ALL"
  | "LIVE"
  | "DRAFT"
  | "COMPLETED"
  | "UNDER_REVIEW"
  | "REJECTED"
  | "CLOSED";

export default function CompanyListingsPage() {
  const query = useMyListings();
  const [tab, setTab] = useState<CampaignTab>("ALL");
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mountCreate, setMountCreate] = useState(false);
  const [mountDetail, setMountDetail] = useState(false);

  useEffect(() => {
    if (creating) setMountCreate(true);
  }, [creating]);
  useEffect(() => {
    if (selectedId) setMountDetail(true);
  }, [selectedId]);

  const items = query.items;

  const counts = useMemo(() => {
    const live = items.filter((l) => l.status === "LIVE").length;
    const drafts = items.filter((l) => l.status === "DRAFT").length;
    const completed = items.filter((l) => l.status === "COMPLETED").length;
    const underReview = items.filter((l) => l.status === "UNDER_REVIEW").length;
    const rejected = items.filter((l) => l.status === "REJECTED").length;
    const closed = items.filter((l) => l.status === "CLOSED").length;
    return {
      total: items.length,
      live,
      drafts,
      completed,
      underReview,
      rejected,
      closed,
    };
  }, [items]);

  const filtered = useMemo(() => {
    if (tab === "ALL") return items;
    return items.filter((l) => l.status === tab);
  }, [items, tab]);

  return (
    <div className="space-y-5">
      <PageTitle
        title="Campaigns"
        description="Manage brand collabs, casting calls, and applicant pipelines."
        actions={
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            Create campaign
          </Button>
        }
      />

      {/* 4 Top Summary Cards */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
        {(
          [
            {
              key: "ALL",
              slate: "SLATE 01",
              tag: "ALL",
              label: "Total",
              hint: "All campaigns",
              count: counts.total,
              tone: "brand",
            },
            {
              key: "LIVE",
              slate: "SLATE 02",
              tag: "ON AIR",
              label: "Live",
              hint: "Accepting pitches",
              count: counts.live,
              tone: "success",
            },
            {
              key: "DRAFT",
              slate: "SLATE 03",
              tag: "PREP",
              label: "Drafts",
              hint: "Unpublished",
              count: counts.drafts,
              tone: "warning",
            },
            {
              key: "COMPLETED",
              slate: "SLATE 04",
              tag: "WRAPPED",
              label: "Completed",
              hint: "Finished shoots",
              count: counts.completed,
              tone: "info",
            },
          ] as const
        ).map((card) => {
          const ratio =
            card.key === "ALL"
              ? card.count > 0
                ? 1
                : 0
              : counts.total > 0
                ? card.count / counts.total
                : 0;
          return (
            <SlateStatCard
              key={card.key}
              slate={card.slate}
              tag={card.tag}
              label={card.label}
              value={card.count}
              hint={card.hint}
              tone={card.tone}
              active={tab === card.key}
              meterRatio={ratio}
              onClick={() => setTab(card.key)}
            />
          );
        })}
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Filter campaigns"
        className="flex flex-wrap items-center gap-1.5 border-b border-border pb-3"
      >
        {(
          [
            { key: "ALL", label: `All (${counts.total})` },
            { key: "LIVE", label: `Live (${counts.live})` },
            { key: "DRAFT", label: `Drafts (${counts.drafts})` },
            { key: "COMPLETED", label: `Completed (${counts.completed})` },
            ...(counts.underReview > 0
              ? [
                  {
                    key: "UNDER_REVIEW" as const,
                    label: `Under review (${counts.underReview})`,
                  },
                ]
              : []),
            ...(counts.rejected > 0
              ? [
                  {
                    key: "REJECTED" as const,
                    label: `Rejected (${counts.rejected})`,
                  },
                ]
              : []),
            ...(counts.closed > 0
              ? [{ key: "CLOSED" as const, label: `Closed (${counts.closed})` }]
              : []),
          ] as { key: CampaignTab; label: string }[]
        ).map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-foreground text-background"
                  : "bg-surface-raised text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Grid */}
      {query.isLoading ? (
        <FeedListSkeleton count={4} />
      ) : query.error ? (
        <ErrorPanel error={query.error} onRetry={() => query.refetch()} />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            illustration="inbox"
            title={
              tab === "ALL" ? "No campaigns yet" : "No campaigns in this status"
            }
            description={
              tab === "ALL"
                ? "Launch a Brand Collab or Casting Call in 3 quick steps."
                : "Switch tabs or create a new campaign."
            }
            action={
              tab === "ALL" ? (
                <Button size="sm" onClick={() => setCreating(true)}>
                  <Plus className="h-4 w-4" />
                  Create campaign
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setTab("ALL")}
                >
                  Show all campaigns
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {filtered.map((item) => (
              <CampaignCard
                key={item.id}
                item={{
                  id: item.id,
                  type: item.type,
                  status: item.status,
                  title: item.title,
                  categoryCodes: item.categoryCodes,
                  cityIds: item.cityIds,
                  isRemote: item.isRemote,
                  compensationType: item.compensationType,
                  budgetMinPaise: item.budgetMinPaise,
                  budgetMaxPaise: item.budgetMaxPaise,
                  barterValuePaise: item.barterValuePaise,
                  reimbursementCapPaise: item.reimbursementCapPaise,
                  applyBy: item.applyBy,
                  appliedCount: item.applicationsCount,
                  shortlistedCount: item.shortlistedCount,
                  selectedCount: item.selectedCount,
                  newApplicantsCount: item.newApplicantsCount,
                }}
                onView={(id) => setSelectedId(id)}
              />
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

      {mountCreate && (
        <CreateCampaignDrawer
          open={creating}
          onOpenChange={setCreating}
          onCreated={(listing) => setSelectedId(listing.id)}
        />
      )}

      {mountDetail && (
        <CampaignDetailDrawer
          listingId={selectedId}
          open={Boolean(selectedId)}
          onOpenChange={(open) => {
            if (!open) setSelectedId(null);
          }}
        />
      )}
    </div>
  );
}
