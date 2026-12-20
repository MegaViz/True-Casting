"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { OpportunityCard } from "@/app/(app)/(talent)/home/components/opportunity-card";
import { OpportunityDrawer } from "@/app/(app)/(talent)/home/components/opportunity-drawer";
import { PageTitle } from "@/components/common/page-parts";
import { FeedListSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Search, SlidersHorizontal, X } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { ErrorPanel } from "@/components/ui/query-state";
import { OptionSelect } from "@/components/ui/select";
import type { CompensationType, Gender, SocialPlatform } from "@/lib/api/types";
import { humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { type FeedFilters, useFeed, useSavedFeed } from "@/services/talent-me";

type OpportunityTab = "ALL" | "COLLAB" | "CASTING" | "SAVED";

function tabFromParam(raw: string | null): OpportunityTab {
  if (raw === "collabs") return "COLLAB";
  if (raw === "casting") return "CASTING";
  if (raw === "saved") return "SAVED";
  return "ALL";
}

function tabToParam(tab: OpportunityTab): string {
  if (tab === "COLLAB") return "collabs";
  if (tab === "CASTING") return "casting";
  if (tab === "SAVED") return "saved";
  return "all";
}

export function OpportunityFeed() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);

  const [tab, setTab] = useState<OpportunityTab>(() =>
    tabFromParam(params.get("tab")),
  );
  const [sort, setSort] = useState<"match" | "recent">(
    params.get("sort") === "recent" ? "recent" : "match",
  );
  const [q, setQ] = useState(params.get("q") ?? "");
  const [payType, setPayType] = useState<CompensationType | "">(
    (params.get("payType") as CompensationType) || "",
  );
  const [city, setCity] = useState(params.get("city") ?? "");
  const [lang, setLang] = useState(params.get("lang") ?? "");
  const [category, setCategory] = useState(params.get("category") ?? "");
  const [platform, setPlatform] = useState<SocialPlatform | "">(
    (params.get("platform") as SocialPlatform) || "",
  );
  const [gender, setGender] = useState<Gender | "">(
    (params.get("gender") as Gender) || "",
  );
  const [showFilters, setShowFilters] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(
    params.get("listing"),
  );

  useEffect(() => {
    function onHeaderSearch(event: Event) {
      const query = (event as CustomEvent<string>).detail;
      setQ(query);
      setTab("ALL");
      setPayType("");
      setCity("");
      setLang("");
      setCategory("");
      setPlatform("");
      setGender("");
    }
    window.addEventListener("tc:opportunity-search", onHeaderSearch);
    return () =>
      window.removeEventListener("tc:opportunity-search", onHeaderSearch);
  }, []);

  // Sync URL query params cleanly.
  useEffect(() => {
    const next = new URLSearchParams();
    if (tab !== "ALL") next.set("tab", tabToParam(tab));
    if (sort !== "match") next.set("sort", sort);
    if (q.trim()) next.set("q", q.trim());
    if (payType) next.set("payType", payType);
    if (city) next.set("city", city);
    if (lang) next.set("lang", lang);
    if (category) next.set("category", category);
    if (platform) next.set("platform", platform);
    if (gender) next.set("gender", gender);
    const qs = next.toString();
    router.replace((qs ? `${pathname}?${qs}` : pathname) as Route, {
      scroll: false,
    });
  }, [
    tab,
    sort,
    q,
    payType,
    city,
    lang,
    category,
    platform,
    gender,
    pathname,
    router,
  ]);

  const filters: FeedFilters = useMemo(
    () => ({
      q: q.trim() || undefined,
      payType: payType || undefined,
      city: city ? Number(city) : undefined,
      lang: lang || undefined,
      category: category || undefined,
      platform: platform || undefined,
      gender: gender || undefined,
      sort,
    }),
    [q, payType, city, lang, category, platform, gender, sort],
  );

  const activeFilterCount = [
    payType,
    city,
    lang,
    category,
    platform,
    gender,
  ].filter(Boolean).length;
  const hasFilters = Boolean(q.trim()) || activeFilterCount > 0;

  const isSavedTab = tab === "SAVED";
  const feedType: "ALL" | "COLLAB" | "CASTING" =
    tab === "COLLAB" ? "COLLAB" : tab === "CASTING" ? "CASTING" : "ALL";

  const feedQuery = useFeed(feedType, filters, { enabled: !isSavedTab });
  const savedQuery = useSavedFeed(isSavedTab);

  const activeQuery = isSavedTab ? savedQuery : feedQuery;

  const filteredSavedItems = useMemo(() => {
    if (!isSavedTab) return [];
    const term = q.trim().toLowerCase();
    return savedQuery.items.filter((item) => {
      if (!term) return true;
      return (
        item.title.toLowerCase().includes(term) ||
        item.company.name.toLowerCase().includes(term)
      );
    });
  }, [isSavedTab, q, savedQuery.items]);

  const items = isSavedTab ? filteredSavedItems : feedQuery.items;

  function clearFilters() {
    setQ("");
    setPayType("");
    setCity("");
    setLang("");
    setCategory("");
    setPlatform("");
    setGender("");
  }

  return (
    <div className="space-y-5">
      <PageTitle
        title="Opportunities"
        description="Brand collabs and casting calls matched to your profile."
      />

      {/* Search, Filters & Sort bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full min-w-0 sm:min-w-[220px] sm:flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search opportunities"
            className="min-h-11 pl-9 pr-12 sm:min-h-0"
            aria-label="Search opportunities"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <Button
          type="button"
          variant={
            showFilters || activeFilterCount > 0 ? "secondary" : "outline"
          }
          onClick={() => setShowFilters((v) => !v)}
          disabled={isSavedTab}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filters
          {activeFilterCount > 0 && (
            <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-semibold text-white">
              {activeFilterCount}
            </span>
          )}
        </Button>

        <div className="w-40">
          <OptionSelect
            value={sort}
            onValueChange={(v) => setSort(v === "recent" ? "recent" : "match")}
            options={[
              { value: "match", label: "Sort: Best match" },
              { value: "recent", label: "Sort: Newest" },
            ]}
            aria-label="Sort opportunities"
          />
        </div>
      </div>

      {/* Expandable Filter Panel */}
      {showFilters && !isSavedTab && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Filter opportunities
            </span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center text-xs font-medium text-brand hover:underline max-sm:min-h-11"
              >
                Reset all
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <OptionSelect
              value={payType}
              onValueChange={(v) => setPayType(v as CompensationType | "")}
              options={[
                { value: "", label: "Any compensation" },
                { value: "PAID", label: "Paid" },
                { value: "BARTER", label: "Barter" },
                { value: "AFFILIATE", label: "Affiliate" },
                { value: "REIMBURSEMENT", label: "Reimbursement" },
              ]}
              aria-label="Compensation"
            />
            <OptionSelect
              value={city}
              onValueChange={setCity}
              options={[
                { value: "", label: "Any city" },
                ...(catalog.data?.cities ?? []).map((c) => ({
                  value: String(c.id),
                  label: c.label,
                })),
              ]}
              aria-label="City"
            />
            <OptionSelect
              value={category}
              onValueChange={setCategory}
              options={[
                { value: "", label: "Any category" },
                ...(catalog.data?.categories ?? [])
                  .filter((c) => c.kind === "TALENT")
                  .map((c) => ({
                    value: c.code,
                    label: c.label,
                  })),
              ]}
              aria-label="Category"
            />
            <OptionSelect
              value={lang}
              onValueChange={setLang}
              options={[
                { value: "", label: "Any language" },
                ...(catalog.data?.languages ?? []).map((l) => ({
                  value: l.code,
                  label: l.label,
                })),
              ]}
              aria-label="Language"
            />
            <OptionSelect
              value={platform}
              onValueChange={(v) => setPlatform(v as SocialPlatform | "")}
              options={[
                { value: "", label: "Any platform" },
                { value: "INSTAGRAM", label: "Instagram" },
                { value: "YOUTUBE", label: "YouTube" },
                { value: "FACEBOOK", label: "Facebook" },
              ]}
              aria-label="Platform"
            />
            <OptionSelect
              value={gender}
              onValueChange={(v) => setGender(v as Gender | "")}
              options={[
                { value: "", label: "Any gender" },
                { value: "FEMALE", label: "Female" },
                { value: "MALE", label: "Male" },
                { value: "OTHER", label: "Other" },
              ]}
              aria-label="Gender"
            />
          </div>
        </div>
      )}

      {/* Active filter pills */}
      {activeFilterCount > 0 && !isSavedTab && (
        <div className="flex flex-wrap items-center gap-1.5">
          {payType && (
            <FilterChip
              label={humanize(payType)}
              onRemove={() => setPayType("")}
            />
          )}
          {city && (
            <FilterChip
              label={look.city(Number(city)) || "City"}
              onRemove={() => setCity("")}
            />
          )}
          {category && (
            <FilterChip
              label={look.category(category)}
              onRemove={() => setCategory("")}
            />
          )}
          {lang && (
            <FilterChip
              label={look.language(lang)}
              onRemove={() => setLang("")}
            />
          )}
          {platform && (
            <FilterChip
              label={humanize(platform)}
              onRemove={() => setPlatform("")}
            />
          )}
          {gender && (
            <FilterChip
              label={humanize(gender)}
              onRemove={() => setGender("")}
            />
          )}
        </div>
      )}

      {/* Segmented Tabs */}
      <div
        role="tablist"
        aria-label="Opportunity categories"
        className="flex flex-wrap items-center gap-1.5 border-b border-border pb-3"
      >
        {(
          [
            { key: "ALL", label: "All opportunities" },
            { key: "COLLAB", label: "Brand collabs" },
            { key: "CASTING", label: "Casting calls" },
            { key: "SAVED", label: "Saved" },
          ] as { key: OpportunityTab; label: string }[]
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
                "min-h-11 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:min-h-0",
                active
                  ? "bg-foreground text-background"
                  : "bg-surface-raised text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Results */}
      {activeQuery.isLoading ? (
        <FeedListSkeleton count={6} />
      ) : activeQuery.error ? (
        <ErrorPanel
          error={activeQuery.error}
          onRetry={() => activeQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            illustration="inbox"
            title={
              isSavedTab ? "No saved opportunities" : "No opportunities match"
            }
            description={
              isSavedTab
                ? "Bookmark any brand collab or casting call to compare and apply later."
                : hasFilters
                  ? "Try clearing a filter or switching tabs."
                  : "New opportunities are added daily. Check back soon."
            }
            action={
              hasFilters ? (
                <Button size="sm" variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : isSavedTab ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setTab("ALL")}
                >
                  Browse all opportunities
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((listing) => (
              <OpportunityCard
                key={listing.id}
                listing={listing}
                onSelect={(item) => setSelectedId(item.id)}
              />
            ))}
          </div>
          {activeQuery.hasNextPage && (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                loading={activeQuery.isFetchingNextPage}
                onClick={() => activeQuery.fetchNextPage()}
              >
                Load more
              </Button>
            </div>
          )}
        </div>
      )}

      <OpportunityDrawer
        listingId={selectedId}
        open={Boolean(selectedId)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      />
    </div>
  );
}

function FilterChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-surface-raised px-2.5 py-1 sm:min-h-0 text-xs font-medium text-foreground">
      <span>{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label} filter`}
        className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground max-sm:-mr-1.5 max-sm:inline-flex max-sm:size-11 max-sm:items-center max-sm:justify-center"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}
