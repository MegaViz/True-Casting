"use client";

import Link from "next/link";
import { useState } from "react";
import { FeatureListingDialog } from "@/app/(app)/(company)/company/components/feature-listing-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Eye,
  MoreHorizontal,
  Pencil,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from "@/components/ui/icons";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import type {
  CompensationType,
  ListingStatus,
  ListingType,
} from "@/lib/api/types";
import { formatDate, formatPaise, formatRange } from "@/lib/format";
import { showSuccessToast } from "@/lib/toast/toast-api";
import { cn } from "@/lib/utils";
import { catalogLookups, useCatalog } from "@/services/catalog";
import {
  useCloseListing,
  useCompleteListing,
  useDeleteListing,
} from "@/services/listings";

export interface CampaignCardItem {
  id: string;
  type: ListingType;
  status: ListingStatus;
  title: string;
  slug?: string;
  categoryCodes: string[];
  cityIds: number[];
  isRemote: boolean;
  compensationType: CompensationType | null;
  budgetMinPaise: number | null;
  budgetMaxPaise: number | null;
  barterValuePaise: number | null;
  reimbursementCapPaise: number | null;
  applyBy: string | null;
  appliedCount: number;
  shortlistedCount: number;
  selectedCount: number;
  newApplicantsCount?: number;
}

function closesLabel(applyBy: string | null): string | null {
  if (!applyBy) return null;
  const days = Math.ceil(
    (new Date(applyBy).getTime() - Date.now()) / (24 * 60 * 60 * 1000),
  );
  if (days < 0) return `Closed ${formatDate(applyBy)}`;
  if (days === 0) return "Closes today";
  if (days === 1) return "Closes tomorrow";
  if (days <= 14) return `Closes in ${days}d`;
  return `Closes ${formatDate(applyBy)}`;
}

function payLabel(item: CampaignCardItem): string {
  if (item.compensationType === "BARTER") {
    return item.barterValuePaise
      ? `Barter · ${formatPaise(item.barterValuePaise)}`
      : "Barter";
  }
  if (item.compensationType === "AFFILIATE") return "Affiliate";
  if (item.compensationType === "REIMBURSEMENT") {
    return item.reimbursementCapPaise
      ? `Up to ${formatPaise(item.reimbursementCapPaise)}`
      : "Reimbursement";
  }
  if (item.compensationType === "UNPAID") return "Unpaid / credits";
  if (item.budgetMinPaise !== null || item.budgetMaxPaise !== null) {
    return formatRange(item.budgetMinPaise, item.budgetMaxPaise);
  }
  return "Per role";
}

export function CampaignCard({
  item,
  onView,
  onEdit,
  className,
}: {
  item: CampaignCardItem;
  onView?: (id: string) => void;
  onEdit?: (id: string) => void;
  className?: string;
}) {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const close = useCloseListing(item.id);
  const complete = useCompleteListing(item.id);
  const deleteDraft = useDeleteListing();
  const [promoting, setPromoting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isLive = item.status === "LIVE";
  const isDraft = item.status === "DRAFT";
  const closes = isLive ? closesLabel(item.applyBy) : null;
  const category = item.categoryCodes[0]
    ? look.category(item.categoryCodes[0])
    : null;
  const location = item.isRemote
    ? "Remote"
    : item.cityIds
        .slice(0, 2)
        .map((id) => look.city(id))
        .filter(Boolean)
        .join(", ") || "All India";
  const metaParts = [category, location, payLabel(item)].filter(Boolean);

  function copyLink() {
    const path = item.slug ? `/l/${item.slug}` : `/home/listing/${item.id}`;
    const url = `${window.location.origin}${path}`;
    void navigator.clipboard?.writeText(url);
    showSuccessToast("Share link copied");
  }

  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-5 transition-colors hover:border-border-strong",
        className,
      )}
    >
      <div className="space-y-3">
        {/* Top row: Type + Status + "..." menu */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Pill tone="brand">
              {item.type === "COLLAB" ? "Brand Collab" : "Casting Call"}
            </Pill>
            <StatusBadge
              status={item.status}
              label={
                isLive && closes
                  ? `LIVE · ${closes}`
                  : isLive
                    ? "LIVE"
                    : undefined
              }
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Campaign actions"
              >
                <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem
                onSelect={() => {
                  if (onView) onView(item.id);
                }}
                asChild={!onView}
              >
                {onView ? (
                  <span className="flex items-center gap-2">
                    <Eye className="h-3.5 w-3.5" />
                    View campaign
                  </span>
                ) : (
                  <Link
                    href={`/company/listings/${item.id}`}
                    className="flex items-center gap-2"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View campaign
                  </Link>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  href={`/company/listings/${item.id}/applicants`}
                  className="flex items-center gap-2"
                >
                  <Users className="h-3.5 w-3.5" />
                  Review applicants
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={onEdit ? () => onEdit(item.id) : undefined}
                asChild={!onEdit}
              >
                {onEdit ? (
                  <span className="flex items-center gap-2">
                    <Pencil className="h-3.5 w-3.5" />
                    Edit campaign
                  </span>
                ) : (
                  <Link
                    href={`/company/listings/${item.id}/edit`}
                    className="flex items-center gap-2"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit campaign
                  </Link>
                )}
              </DropdownMenuItem>

              {isLive && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={copyLink}>
                    <span className="flex items-center gap-2">
                      <Copy className="h-3.5 w-3.5" />
                      Copy share link
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setPromoting(true)}>
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-brand" />
                      Promote listing
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => close.mutate()}>
                    <span className="flex items-center gap-2">
                      <XCircle className="h-3.5 w-3.5" />
                      Close applications
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => complete.mutate()}>
                    <span className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark completed
                    </span>
                  </DropdownMenuItem>
                </>
              )}
              {isDraft && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => setConfirmDelete(true)}
                    className="text-destructive focus:text-destructive"
                  >
                    <span className="flex items-center gap-2">
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete draft
                    </span>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Title & Meta */}
        <div>
          {onView ? (
            <button
              type="button"
              onClick={() => onView(item.id)}
              className="text-left font-display text-base font-semibold leading-snug text-foreground hover:text-brand"
            >
              {item.title || "Untitled campaign"}
            </button>
          ) : (
            <Link
              href={`/company/listings/${item.id}`}
              className="block font-display text-base font-semibold leading-snug text-foreground hover:text-brand"
            >
              {item.title || "Untitled campaign"}
            </Link>
          )}
          <p className="mt-1 truncate text-xs text-muted-foreground">
            {metaParts.join(" · ")}
          </p>
        </div>

        {/* Pipeline Stat Boxes */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-border/80 bg-surface-raised/50 p-2.5 text-center">
            <p className="font-display text-lg font-bold text-foreground tabular-nums">
              {item.appliedCount}
            </p>
            <p className="text-[11px] text-muted-foreground">Applied</p>
          </div>
          <div className="rounded-lg border border-border/80 bg-surface-raised/50 p-2.5 text-center">
            <p className="font-display text-lg font-bold text-foreground tabular-nums">
              {item.shortlistedCount}
            </p>
            <p className="text-[11px] text-muted-foreground">Shortlisted</p>
          </div>
          <div className="rounded-lg border border-border/80 bg-surface-raised/50 p-2.5 text-center">
            <p className="font-display text-lg font-bold text-foreground tabular-nums">
              {item.selectedCount}
            </p>
            <p className="text-[11px] text-muted-foreground">Selected</p>
          </div>
        </div>
      </div>

      {/* Footer CTAs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
        {onView ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onView(item.id)}
          >
            View campaign
          </Button>
        ) : (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/company/listings/${item.id}`}>View campaign</Link>
          </Button>
        )}

        <Button size="sm" asChild>
          <Link href={`/company/listings/${item.id}/applicants`}>
            Review applicants
            {item.newApplicantsCount ? ` (${item.newApplicantsCount} new)` : ""}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      {promoting && (
        <FeatureListingDialog
          listingId={item.id}
          open
          onOpenChange={(open) => !open && setPromoting(false)}
        />
      )}
      {confirmDelete && (
        <ConfirmDialog
          open
          onOpenChange={setConfirmDelete}
          title="Delete this draft?"
          description={`"${item.title || "Untitled campaign"}" will be permanently removed.`}
          destructive
          confirmLabel="Delete draft"
          loading={deleteDraft.isPending}
          onConfirm={async () => {
            await deleteDraft.mutateAsync(item.id);
            setConfirmDelete(false);
          }}
        />
      )}
    </div>
  );
}
