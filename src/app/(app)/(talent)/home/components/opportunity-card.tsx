"use client";

import Link from "next/link";
import { VerifiedTick } from "@/components/common/verified-tick";
import { Bookmark, BookmarkCheck, Sparkles } from "@/components/ui/icons";
import { NameAvatar } from "@/components/ui/name-avatar";
import { Pill } from "@/components/ui/status-badge";
import type { Listing } from "@/lib/api/types";
import { formatDate, formatPaise, formatRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { useToggleSaveListing } from "@/services/talent-me";

export function listingPayLabel(listing: Listing): string {
  const c = listing.compensation;
  if (c.type === "BARTER") {
    return c.barterValuePaise
      ? `Barter · ${formatPaise(c.barterValuePaise)}`
      : "Barter collaboration";
  }
  if (c.type === "AFFILIATE") return "Affiliate / commission";
  if (c.type === "REIMBURSEMENT") {
    return c.reimbursementCapPaise
      ? `Up to ${formatPaise(c.reimbursementCapPaise)}`
      : "Expense reimbursement";
  }
  if (c.type === "UNPAID") return "Unpaid / credits";
  if (c.budgetMinPaise !== null || c.budgetMaxPaise !== null) {
    return formatRange(c.budgetMinPaise, c.budgetMaxPaise);
  }
  const rolePay = listing.roles.find((r) => r.payPaise !== null)?.payPaise;
  if (rolePay) return `From ${formatPaise(rolePay)}`;
  return "Budget on discussion";
}

export function closesInLabel(applyBy: string | null): string | null {
  if (!applyBy) return null;
  const ms = new Date(applyBy).getTime() - Date.now();
  const days = Math.ceil(ms / (24 * 60 * 60 * 1000));
  if (days < 0) return `Closed ${formatDate(applyBy)}`;
  if (days === 0) return "Closes today";
  if (days === 1) return "Closes tomorrow";
  if (days <= 14) return `Closes in ${days}d`;
  return `Closes ${formatDate(applyBy)}`;
}

export function OpportunityCard({
  listing,
  onSelect,
  className,
}: {
  listing: Listing;
  onSelect?: (listing: Listing) => void;
  className?: string;
}) {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const toggleSave = useToggleSaveListing();
  const saved = Boolean(listing.isSaved);
  const closes = closesInLabel(listing.applyBy);

  const cityNames = listing.isRemote
    ? "Remote"
    : listing.cityIds
        .slice(0, 2)
        .map((id) => look.city(id))
        .filter(Boolean)
        .join(", ") || "All India";
  const category = listing.categoryCodes[0]
    ? look.category(listing.categoryCodes[0])
    : null;
  const deliverables = listing.deliverables
    .slice(0, 2)
    .map((d) => `${d.count} ${d.kind.replace(/_/g, " ").toLowerCase()}`)
    .join(" · ");

  const inner = (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <NameAvatar name={listing.company.name} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-medium text-foreground">
                  {listing.company.name}
                </span>
                {listing.company.verified && <VerifiedTick />}
              </div>
              <p className="truncate text-[11px] text-muted-foreground">
                {cityNames}
                {category ? ` · ${category}` : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label={saved ? "Remove from saved" : "Save opportunity"}
            aria-pressed={saved}
            disabled={toggleSave.isPending}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleSave.mutate({ listingId: listing.id, save: !saved });
            }}
            className={cn(
              "inline-flex h-11 w-11 shrink-0 items-center justify-center sm:h-7 sm:w-7 rounded-lg border transition-colors",
              saved
                ? "border-brand/30 bg-brand/10 text-brand"
                : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground",
            )}
          >
            {saved ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone="brand">
            {listing.type === "COLLAB" ? "Brand Collab" : "Casting Call"}
          </Pill>
          {closes && <Pill tone="neutral">{closes}</Pill>}
          {listing.featured.isFeatured && <Pill tone="warning">Featured</Pill>}
        </div>

        <div className="space-y-1">
          <h3 className="line-clamp-2 font-display text-[15px] font-semibold leading-snug text-foreground group-hover:text-brand">
            {listing.title || "Untitled opportunity"}
          </h3>
          {deliverables && (
            <p className="truncate text-xs text-muted-foreground">
              {deliverables}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold text-foreground tabular-nums">
            {listingPayLabel(listing)}
          </p>
        </div>

        {typeof listing.matchPercent === "number" && (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide tabular-nums",
              listing.matchPercent >= 80
                ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "bg-brand/10 text-brand",
            )}
          >
            <Sparkles className="h-3 w-3" aria-hidden />
            {listing.matchPercent}% match
          </span>
        )}
      </div>
    </div>
  );

  const cardClasses = cn(
    "group block w-full rounded-xl border border-border bg-card p-4 text-left transition-colors duration-150 hover:border-brand/40",
    className,
  );

  if (onSelect) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(listing)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect(listing);
          }
        }}
        className={cn(cardClasses, "cursor-pointer")}
      >
        {inner}
      </div>
    );
  }

  return (
    <Link href={`/home/listing/${listing.id}`} className={cardClasses}>
      {inner}
    </Link>
  );
}
