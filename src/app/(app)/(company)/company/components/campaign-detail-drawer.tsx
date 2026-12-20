"use client";

import Link from "next/link";
import { useState } from "react";
import { FeatureListingDialog } from "@/app/(app)/(company)/company/components/feature-listing-dialog";
import { ListingDetailSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { RightDrawer, RightDrawerContent } from "@/components/ui/drawer";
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
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Sparkles,
  XCircle,
} from "@/components/ui/icons";
import { ErrorPanel } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { followerRange } from "@/lib/follower-range";
import {
  formatDate,
  formatDateRange,
  formatPaise,
  formatRange,
  humanize,
} from "@/lib/format";
import { showSuccessToast } from "@/lib/toast/toast-api";
import { catalogLookups, useCatalog } from "@/services/catalog";
import {
  useCloseListing,
  useCompleteListing,
  useListing,
  useMyListings,
} from "@/services/listings";

export function CampaignDetailDrawer({
  listingId,
  open,
  onOpenChange,
  onEdit,
}: {
  listingId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit?: (id: string, step?: "basics" | "requirements" | "budget") => void;
}) {
  const id = listingId ?? "";
  const detail = useListing(open && id ? id : undefined);
  const mine = useMyListings();
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const close = useCloseListing(id);
  const complete = useCompleteListing(id);
  const [promoting, setPromoting] = useState(false);

  const listing = detail.data;
  const summary = mine.items.find((l) => l.id === id);

  function copyShareLink() {
    if (!listing) return;
    const url = `${window.location.origin}/l/${listing.slug}`;
    void navigator.clipboard?.writeText(url);
    showSuccessToast("Share link copied");
  }

  return (
    <RightDrawer open={open} onOpenChange={onOpenChange}>
      <RightDrawerContent
        title={listing?.title || "Campaign details"}
        brandLabel="TRUE CASTING"
        topRight={
          listing ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Campaign options"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild>
                  <Link
                    href={`/company/listings/${listing.id}`}
                    className="flex items-center gap-2"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open full page
                  </Link>
                </DropdownMenuItem>
                {listing.status === "LIVE" && (
                  <>
                    <DropdownMenuItem onSelect={copyShareLink}>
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
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null
        }
        footer={
          listing ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {onEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onEdit(listing.id)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit campaign
                </Button>
              ) : (
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/company/listings/${listing.id}/edit`}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit campaign
                  </Link>
                </Button>
              )}

              <Button size="sm" asChild>
                <Link href={`/company/listings/${listing.id}/applicants`}>
                  Review applicants
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          ) : undefined
        }
      >
        {detail.isLoading ? (
          <ListingDetailSkeleton />
        ) : detail.error || !listing ? (
          <ErrorPanel error={detail.error} onRetry={() => detail.refetch()} />
        ) : (
          <div className="space-y-5">
            {/* Status badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Pill tone="brand">
                {listing.type === "COLLAB" ? "Brand Collab" : "Casting Call"}
              </Pill>
              <StatusBadge
                status={listing.status}
                label={
                  listing.status === "LIVE" ? "CAMPAIGN IS LIVE" : undefined
                }
              />
              {listing.featured.isFeatured && (
                <Pill tone="warning">Featured</Pill>
              )}
              {listing.boosted?.isBoosted && (
                <Pill tone="warning">Top of search</Pill>
              )}
            </div>

            <div>
              <h2 className="font-display text-xl font-bold text-foreground">
                {listing.title || "Untitled campaign"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {listing.isRemote
                  ? "Remote"
                  : listing.cityIds.map((c) => look.city(c)).join(", ") ||
                    "All India"}
                {listing.applyBy
                  ? ` · Closes ${formatDate(listing.applyBy)}`
                  : ""}
              </p>
            </div>

            {listing.status === "REJECTED" && listing.rejectReason && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-700 dark:text-red-300">
                <p className="font-semibold">
                  Changes needed before publishing
                </p>
                <p className="mt-1">{listing.rejectReason}</p>
              </div>
            )}

            {listing.status === "UNDER_REVIEW" && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
                {listing.previouslyPublished
                  ? "Edited campaign is under moderation review. Your live post remains active until approved."
                  : "Submitted for quality review. Matching talent will see this campaign as soon as it goes live."}
              </div>
            )}

            {/* 4 Stats Row */}
            <div className="grid grid-cols-4 gap-2">
              <div className="rounded-xl border border-border bg-surface-raised/50 p-3 text-center">
                <p className="font-display text-lg font-bold text-foreground tabular-nums">
                  {summary?.applicationsCount ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground">Applied</p>
              </div>
              <div className="rounded-xl border border-border bg-surface-raised/50 p-3 text-center">
                <p className="font-display text-lg font-bold text-foreground tabular-nums">
                  {summary?.shortlistedCount ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground">Shortlisted</p>
              </div>
              <div className="rounded-xl border border-border bg-surface-raised/50 p-3 text-center">
                <p className="font-display text-lg font-bold text-foreground tabular-nums">
                  {summary?.selectedCount ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground">Selected</p>
              </div>
              <div className="rounded-xl border border-border bg-surface-raised/50 p-3 text-center">
                <p className="font-display text-lg font-bold text-foreground tabular-nums">
                  {listing.views ?? 0}
                </p>
                <p className="text-[11px] text-muted-foreground">Views</p>
              </div>
            </div>

            {/* Brief Section */}
            <div className="rounded-xl border border-border bg-surface/50 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">Brief</h3>
                <Link
                  href={`/company/listings/${listing.id}/edit?step=basics`}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  Edit
                </Link>
              </div>
              <p className="whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
                {listing.description || "No brief written yet."}
              </p>
            </div>

            {/* Requirements Section */}
            <div className="rounded-xl border border-border bg-surface/50 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Requirements
                </h3>
                <Link
                  href={`/company/listings/${listing.id}/edit?step=requirements`}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  Edit
                </Link>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {listing.categoryCodes.map((c) => (
                  <Pill key={c}>{look.category(c)}</Pill>
                ))}
                {listing.languageCodes.map((l) => (
                  <Pill key={l} tone="info">
                    {look.language(l)}
                  </Pill>
                ))}
                {listing.platforms.map((p) => (
                  <Pill key={p}>{humanize(p)}</Pill>
                ))}
                {(listing.requirements.followerMin !== null ||
                  listing.requirements.followerMax !== null) && (
                  <Pill>
                    {followerRange(
                      listing.requirements.followerMin,
                      listing.requirements.followerMax,
                    )}
                  </Pill>
                )}
              </div>
            </div>

            {/* Budget & Deliverables */}
            <div className="rounded-xl border border-border bg-surface/50 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Budget & deliverables
                </h3>
                <Link
                  href={`/company/listings/${listing.id}/edit?step=budget`}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  Edit
                </Link>
              </div>
              <dl className="grid gap-2 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Compensation</dt>
                  <dd className="mt-0.5 font-semibold text-foreground tabular-nums">
                    {listing.compensation.type
                      ? humanize(listing.compensation.type)
                      : "—"}{" "}
                    {listing.compensation.budgetMinPaise !== null ||
                    listing.compensation.budgetMaxPaise !== null
                      ? `(${formatRange(
                          listing.compensation.budgetMinPaise,
                          listing.compensation.budgetMaxPaise,
                        )})`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Campaign schedule</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {formatDateRange(listing.shoot.start, listing.shoot.end) ||
                      "TBD"}
                  </dd>
                </div>
              </dl>
              {listing.deliverables.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {listing.deliverables.map((d, idx) => (
                    <Pill key={`${d.kind}-${idx}`}>
                      {d.count}× {humanize(d.kind)}
                    </Pill>
                  ))}
                </div>
              )}
              {listing.roles.length > 0 && (
                <ul className="space-y-1.5 pt-1 text-xs">
                  {listing.roles.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between rounded-lg border border-border/70 bg-card px-3 py-2"
                    >
                      <span className="font-medium text-foreground">
                        {r.title}
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {r.payPaise !== null ? formatPaise(r.payPaise) : "TBD"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </RightDrawerContent>

      {promoting && listing && (
        <FeatureListingDialog
          listingId={listing.id}
          open
          onOpenChange={(v) => !v && setPromoting(false)}
        />
      )}
    </RightDrawer>
  );
}
