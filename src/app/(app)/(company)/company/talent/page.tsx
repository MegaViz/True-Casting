"use client";

/**
 * Talent search: 2-column discovery workbench with grouped collapsible filter
 * rail on the left and 3-column dossier cards on the right.
 */
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type ReactNode, Suspense, useEffect, useMemo, useState } from "react";
import { AddToShortlist } from "@/app/(app)/(company)/company/components/add-to-shortlist";
import { ShortlistBar } from "@/app/(app)/(company)/company/talent/components/shortlist-bar";

const TalentProfileDrawer = dynamic(
  () =>
    import(
      "@/app/(app)/(company)/company/components/talent-profile-drawer"
    ).then((mod) => mod.TalentProfileDrawer),
  { ssr: false },
);

import {
  bucketOf,
  ENGAGEMENT_BUCKETS,
} from "@/app/(app)/(company)/company/utils/filter-buckets";
import { Field, PageTitle, Section } from "@/components/common/page-parts";
import { TalentSearchGridSkeleton } from "@/components/common/skeletons";
import { useStateFilter } from "@/components/common/state-city-fields";
import { VerifiedTick } from "@/components/common/verified-tick";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ArrowUpRight,
  ChevronDown,
  Filter,
  FilterX,
  Search,
  X,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { ErrorPanel } from "@/components/ui/query-state";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlState } from "@/hooks/use-url-state";
import type { TalentSearchFilters } from "@/lib/api/types";
import {
  formatCount,
  formatPaise,
  humanize,
  rupeesToPaise,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { useCompany } from "@/services/company";
import { useTalentSearch } from "@/services/talent";

const KEYS = [
  "q",
  "categories",
  "city",
  "languages",
  "gender",
  "ageMin",
  "ageMax",
  "heightMin",
  "heightMax",
  "bodyType",
  "screenAge",
  "platform",
  "followersMin",
  "followersMax",
  "niche",
  "rateMin",
  "rateMax",
  "kycApproved",
  "hasShowreel",
  "screenAgeMin",
  "screenAgeMax",
  "engagement",
  "willingToTravel",
  "verifiedStats",
  "sort",
] as const;

const QUICK_CHIPS = [
  { value: "", label: "All talent" },
  { value: "INFLUENCER", label: "Creators" },
  { value: "ACTOR", label: "Actors" },
  { value: "MODEL", label: "Models" },
];

const num = (value: string) => (value === "" ? undefined : Number(value));

function FilterGroup({
  title,
  defaultOpen = false,
  count = 0,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  count?: number;
  children: ReactNode;
}) {
  return (
    <details
      open={defaultOpen || count > 0}
      className="group border-b border-border/70 py-2.5 first:pt-0 last:border-b-0 last:pb-0"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold tracking-wide text-foreground select-none">
        <span className="flex items-center gap-1.5">
          {title}
          {count > 0 && (
            <span className="rounded-full bg-brand/10 px-1.5 py-0.5 text-[11px] font-semibold text-brand tabular-nums">
              {count}
            </span>
          )}
        </span>
        <ChevronDown
          className="h-3.5 w-3.5 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="mt-2.5 space-y-2.5">{children}</div>
    </details>
  );
}

function TalentSearch() {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const company = useCompany();
  const [params, setParams] = useUrlState(KEYS);
  const [text, setText] = useState(params.q);
  const [quickView, setQuickView] = useState<string | null>(null);
  const [mountQuickView, setMountQuickView] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const q = useDebounce(text, 400);

  useEffect(() => {
    if (quickView) setMountQuickView(true);
  }, [quickView]);

  useEffect(() => {
    if (q !== params.q) setParams({ q });
  }, [q, params.q, setParams]);

  const filters = useMemo<TalentSearchFilters>(
    () => ({
      q: params.q.trim().length >= 2 ? params.q.trim() : undefined,
      categories: params.categories || undefined,
      city: num(params.city),
      languages: params.languages || undefined,
      gender: (params.gender || undefined) as TalentSearchFilters["gender"],
      ageMin: num(params.ageMin),
      ageMax: num(params.ageMax),
      heightMin: num(params.heightMin),
      heightMax: num(params.heightMax),
      bodyType: params.bodyType || undefined,
      screenAge: num(params.screenAge),
      platform: (params.platform ||
        undefined) as TalentSearchFilters["platform"],
      followersMin: num(params.followersMin),
      followersMax: num(params.followersMax),
      niche: params.niche || undefined,
      rateMin: params.rateMin
        ? (rupeesToPaise(params.rateMin) ?? undefined)
        : undefined,
      rateMax: params.rateMax
        ? (rupeesToPaise(params.rateMax) ?? undefined)
        : undefined,
      kycApproved: params.kycApproved === "true" ? "true" : undefined,
      hasShowreel: params.hasShowreel === "true" ? "true" : undefined,
      screenAgeMin: num(params.screenAgeMin),
      screenAgeMax: num(params.screenAgeMax),
      engagementMin: bucketOf(ENGAGEMENT_BUCKETS, params.engagement)?.min,
      willingToTravel: params.willingToTravel === "true" ? "true" : undefined,
      verifiedStats: params.verifiedStats === "true" ? "true" : undefined,
      sort: (params.sort || "relevance") as TalentSearchFilters["sort"],
    }),
    [params],
  );
  const results = useTalentSearch(filters);
  const active = KEYS.filter((key) => key !== "sort" && params[key]).length;
  const basicsCount = [
    params.categories,
    params.city,
    params.languages,
    params.gender,
    params.ageMin,
    params.ageMax,
  ].filter(Boolean).length;
  const creatorCount = [
    params.platform,
    params.followersMin,
    params.followersMax,
    params.niche,
    params.engagement,
    params.rateMin,
    params.rateMax,
  ].filter(Boolean).length;
  const castingCount = [
    params.heightMin,
    params.heightMax,
    params.bodyType,
    params.screenAge,
    params.screenAgeMin,
    params.screenAgeMax,
  ].filter(Boolean).length;
  const trustCount = [
    params.willingToTravel,
    params.verifiedStats,
    params.kycApproved,
    params.hasShowreel,
  ].filter(Boolean).length;

  const geo = useStateFilter(catalog.data?.cities ?? [], params.city);

  const select = (
    key: (typeof KEYS)[number],
    label: string,
    options: { value: string; label: string }[],
  ) => (
    <Field id={`f-${key}`} label={label}>
      {options.length > 6 ? (
        <Combobox
          id={`f-${key}`}
          value={params[key]}
          onValueChange={(value) => setParams({ [key]: value })}
          options={[{ value: "", label: "Any" }, ...options]}
          searchPlaceholder={`Search ${label.toLowerCase()}…`}
        />
      ) : (
        <OptionSelect
          id={`f-${key}`}
          value={params[key]}
          onValueChange={(value) => setParams({ [key]: value })}
          options={[{ value: "", label: "Any" }, ...options]}
        />
      )}
    </Field>
  );
  const numberInput = (
    key: (typeof KEYS)[number],
    label: string,
    placeholder?: string,
  ) => (
    <Field id={`f-${key}`} label={label}>
      <Input
        id={`f-${key}`}
        type="number"
        min={0}
        placeholder={placeholder}
        value={params[key]}
        onChange={(event) => setParams({ [key]: event.target.value })}
      />
    </Field>
  );

  return (
    <div className="space-y-4">
      <PageTitle
        title="Talent search"
        description="Find creators and actors by craft, look, reach and rates. Contact details stay hidden until you work together."
        actions={
          company.data && !company.data.verified ? (
            <Pill tone="warning">
              Minors visible to verified companies only
            </Pill>
          ) : undefined
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside
          className={cn(
            "lg:sticky lg:top-14",
            !mobileFiltersOpen && "hidden lg:block",
          )}
        >
          <Section
            title="Filters"
            className="lg:max-h-[calc(100dvh-4.5rem)] lg:overflow-y-auto"
            bodyClassName="p-3.5"
            actions={
              active > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setText("");
                    setParams(Object.fromEntries(KEYS.map((k) => [k, null])));
                  }}
                >
                  <FilterX className="h-3.5 w-3.5" /> Clear ({active})
                </Button>
              )
            }
          >
            <FilterGroup
              title="Basics & location"
              defaultOpen
              count={basicsCount}
            >
              {select(
                "categories",
                "Category",
                (catalog.data?.categories ?? [])
                  .filter((c) => c.kind === "TALENT")
                  .map((c) => ({ value: c.code, label: c.label })),
              )}
              <Field id="f-state" label="State">
                <Combobox
                  id="f-state"
                  value={geo.stateCode}
                  onValueChange={(value) => {
                    geo.setStateCode(value);
                    setParams({ city: "" });
                  }}
                  options={[{ value: "", label: "Any" }, ...geo.states]}
                  searchPlaceholder="Search state…"
                />
              </Field>
              {select(
                "city",
                "City",
                geo.cities.map((c) => ({
                  value: String(c.id),
                  label: c.label,
                })),
              )}
              {select(
                "languages",
                "Language",
                (catalog.data?.languages ?? []).map((c) => ({
                  value: c.code,
                  label: c.label,
                })),
              )}
              {select("gender", "Gender", [
                { value: "FEMALE", label: "Female" },
                { value: "MALE", label: "Male" },
                { value: "OTHER", label: "Other" },
              ])}
              <div className="grid grid-cols-2 gap-2">
                {numberInput("ageMin", "Age from")}
                {numberInput("ageMax", "Age to")}
              </div>
            </FilterGroup>

            <FilterGroup title="Reach & rates" defaultOpen count={creatorCount}>
              {select("platform", "Platform", [
                { value: "INSTAGRAM", label: "Instagram" },
                { value: "YOUTUBE", label: "YouTube" },
                { value: "FACEBOOK", label: "Facebook" },
              ])}
              {select(
                "niche",
                "Niche",
                (catalog.data?.niches ?? []).map((c) => ({
                  value: c.code,
                  label: c.label,
                })),
              )}
              {select("engagement", "Engagement", ENGAGEMENT_BUCKETS)}
              <div className="grid grid-cols-2 gap-2">
                {numberInput("followersMin", "Followers min")}
                {numberInput("followersMax", "Followers max")}
                {numberInput("rateMin", "Rate min (₹)")}
                {numberInput("rateMax", "Rate max (₹)")}
              </div>
            </FilterGroup>

            <FilterGroup title="Casting specs" count={castingCount}>
              {select(
                "bodyType",
                "Body type",
                (catalog.data?.bodyTypes ?? []).map((c) => ({
                  value: c.code,
                  label: c.label,
                })),
              )}
              <div className="grid grid-cols-2 gap-2">
                {numberInput("heightMin", "Height min (cm)")}
                {numberInput("heightMax", "Height max (cm)")}
                {numberInput("screenAgeMin", "Screen age min")}
                {numberInput("screenAgeMax", "Screen age max")}
              </div>
              {numberInput("screenAge", "Plays exact age")}
            </FilterGroup>

            <FilterGroup title="Trust & media" count={trustCount}>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Checkbox
                  checked={params.kycApproved === "true"}
                  onCheckedChange={(checked) =>
                    setParams({
                      kycApproved: checked === true ? "true" : null,
                    })
                  }
                />
                KYC verified only
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Checkbox
                  checked={params.verifiedStats === "true"}
                  onCheckedChange={(checked) =>
                    setParams({
                      verifiedStats: checked === true ? "true" : null,
                    })
                  }
                />
                Verified stats only
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Checkbox
                  checked={params.hasShowreel === "true"}
                  onCheckedChange={(checked) =>
                    setParams({
                      hasShowreel: checked === true ? "true" : null,
                    })
                  }
                />
                Has a showreel
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Checkbox
                  checked={params.willingToTravel === "true"}
                  onCheckedChange={(checked) =>
                    setParams({
                      willingToTravel: checked === true ? "true" : null,
                    })
                  }
                />
                Willing to travel
              </label>
            </FilterGroup>
          </Section>
        </aside>

        <div className="min-w-0 space-y-3">
          <div className="space-y-2.5 rounded-xl border border-border bg-card p-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex-1">
                <Input
                  type="search"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="Search by name, skill, category or city…"
                  aria-label="Search talent by name, skill, category or city"
                  icon={<Search className="h-4 w-4" aria-hidden />}
                />
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="lg:hidden"
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                >
                  <Filter className="h-3.5 w-3.5" aria-hidden />
                  Filters{active > 0 ? ` (${active})` : ""}
                </Button>
                <OptionSelect
                  value={params.sort || "relevance"}
                  onValueChange={(value) =>
                    setParams({ sort: value === "relevance" ? null : value })
                  }
                  options={[
                    { value: "relevance", label: "Best match" },
                    { value: "followers", label: "Most followers" },
                    { value: "recent", label: "Recently active" },
                  ]}
                  aria-label="Sort"
                  className="flex-1 sm:w-44"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Talent type"
                className="flex flex-wrap gap-1.5"
              >
                {QUICK_CHIPS.map((chip) => (
                  <Button
                    key={chip.label}
                    size="sm"
                    variant={
                      params.categories === chip.value ? "default" : "outline"
                    }
                    aria-pressed={params.categories === chip.value}
                    onClick={() =>
                      setParams({ categories: chip.value || null })
                    }
                  >
                    {chip.label}
                  </Button>
                ))}
              </div>
              {results.firstPage && (
                <p
                  className="text-xs font-medium tabular-nums text-muted-foreground"
                  aria-live="polite"
                >
                  {results.firstPage.total}
                  {results.firstPage.totalCapped ? "+" : ""} talent match
                </p>
              )}
            </div>
          </div>

          {active > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                params.categories
                  ? {
                      key: "categories",
                      label: `Categories: ${params.categories
                        .split(",")
                        .map((c) => look.category(c))
                        .join(", ")}`,
                    }
                  : null,
                params.city
                  ? {
                      key: "city",
                      label: `City: ${look.city(Number(params.city)) || params.city}`,
                    }
                  : null,
                params.languages
                  ? {
                      key: "languages",
                      label: `Languages: ${params.languages
                        .split(",")
                        .map(look.language)
                        .join(", ")}`,
                    }
                  : null,
                params.gender
                  ? { key: "gender", label: humanize(params.gender) }
                  : null,
                params.platform
                  ? { key: "platform", label: humanize(params.platform) }
                  : null,
                params.niche
                  ? {
                      key: "niche",
                      label: `Niche: ${look.niche(params.niche)}`,
                    }
                  : null,
                params.kycApproved === "true"
                  ? { key: "kycApproved", label: "ID verified" }
                  : null,
                params.hasShowreel === "true"
                  ? { key: "hasShowreel", label: "Has showreel" }
                  : null,
                params.willingToTravel === "true"
                  ? { key: "willingToTravel", label: "Willing to travel" }
                  : null,
                params.verifiedStats === "true"
                  ? { key: "verifiedStats", label: "Verified API stats" }
                  : null,
                params.rateMax
                  ? {
                      key: "rateMax",
                      label: `Max rate: ${formatPaise(rupeesToPaise(params.rateMax))}`,
                    }
                  : null,
                params.engagement
                  ? { key: "engagement", label: `ER: ${params.engagement}` }
                  : null,
              ]
                .filter((chip): chip is { key: string; label: string } =>
                  Boolean(chip),
                )
                .map((chip) => (
                  <span
                    key={chip.key}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-raised px-2.5 py-0.5 text-xs font-medium text-foreground"
                  >
                    <span>{chip.label}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${chip.label} filter`}
                      onClick={() => setParams({ [chip.key]: "" })}
                      className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
            </div>
          )}

          {results.isLoading ? (
            <TalentSearchGridSkeleton count={6} />
          ) : results.error && results.items.length === 0 ? (
            <ErrorPanel
              error={results.error}
              onRetry={() => results.refetch()}
            />
          ) : results.items.length === 0 ? (
            <div className="rounded-xl border border-border bg-card">
              <EmptyState
                illustration="people"
                title="No talent matches these filters"
                description="Try fewer filters or a broader city or category."
              />
            </div>
          ) : (
            <ul className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {results.items.map((talent) => {
                const name = talent.stageName || talent.displayName;
                const rateText =
                  talent.reelRatePaise !== null
                    ? `${formatPaise(talent.reelRatePaise)}/reel`
                    : talent.minRatePaise !== null
                      ? formatPaise(talent.minRatePaise)
                      : "—";

                return (
                  <li
                    key={talent.id}
                    className="flex flex-col justify-between rounded-xl border border-border bg-card p-3.5 transition-colors hover:border-border-strong"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/company/talent/${talent.id}` as Route}
                          className="flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {talent.profilePhoto?.url ? (
                            <MediaPreview
                              media={talent.profilePhoto}
                              variant="w320"
                              className="h-12 w-12 shrink-0 rounded-full"
                            />
                          ) : (
                            <NameAvatar name={name} size="lg" />
                          )}
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 font-medium text-foreground">
                              <span className="truncate">{name}</span>
                              {talent.kycVerified && <VerifiedTick />}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {[
                                talent.age !== null
                                  ? `${talent.age} yrs`
                                  : null,
                                talent.gender ? humanize(talent.gender) : null,
                                look.city(talent.cityId),
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                        </Link>
                        {talent.matchPercent !== null && (
                          <Pill tone="brand" className="shrink-0">
                            {talent.matchPercent}% match
                          </Pill>
                        )}
                      </div>

                      <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-border/70 bg-surface-raised/50 px-2.5 py-2 text-center">
                        <div>
                          <dt className="text-[11px] font-medium text-muted-foreground">
                            Followers
                          </dt>
                          <dd className="text-xs font-semibold tabular-nums text-foreground">
                            {formatCount(talent.followersTotal)}
                          </dd>
                        </div>
                        <div className="border-x border-border/60 px-1">
                          <dt className="text-[11px] font-medium text-muted-foreground">
                            Engagement
                          </dt>
                          <dd className="text-xs font-semibold tabular-nums text-foreground">
                            {talent.engagementRate !== null
                              ? `${talent.engagementRate}%`
                              : "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-medium text-muted-foreground">
                            Rate
                          </dt>
                          <dd className="truncate text-xs font-semibold tabular-nums text-foreground">
                            {rateText}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-2.5 flex flex-wrap gap-1">
                        {talent.shortlistIds.length > 0 && (
                          <Pill tone="info">Shortlisted</Pill>
                        )}
                        {talent.kycVerified && <Pill tone="success">KYC</Pill>}
                        {talent.categoryCodes.slice(0, 2).map((code) => (
                          <Pill key={code}>{look.category(code)}</Pill>
                        ))}
                        {talent.nicheCodes.slice(0, 1).map((code) => (
                          <Pill key={code}>{look.niche(code)}</Pill>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                      <AddToShortlist talentId={talent.id} />
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setQuickView(talent.id)}
                          aria-label={`Quick view of ${name}`}
                        >
                          Quick view
                        </Button>
                        <Button size="icon-sm" variant="ghost" asChild>
                          <Link
                            href={`/company/talent/${talent.id}` as Route}
                            aria-label={`Open full profile of ${name}`}
                            title="Full profile"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {results.hasNextPage && (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                loading={results.isFetchingNextPage}
                onClick={() => results.fetchNextPage()}
              >
                Load more talent
              </Button>
            </div>
          )}
        </div>
      </div>

      <ShortlistBar />
      {mountQuickView && (
        <TalentProfileDrawer
          talentId={quickView}
          open={Boolean(quickView)}
          onOpenChange={(open) => {
            if (!open) setQuickView(null);
          }}
        />
      )}
    </div>
  );
}

export default function TalentSearchPage() {
  return (
    <Suspense>
      <TalentSearch />
    </Suspense>
  );
}
