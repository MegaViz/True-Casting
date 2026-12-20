"use client";

/**
 * Applicants for one listing: 2-column Review Workbench with sticky Filter Rail
 * on left (xl+) and Status Tabs + Bulk Actions + DataTable on right.
 */
import type { ColumnDef } from "@tanstack/react-table";
import type { Route } from "next";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { ApplicantActions } from "@/app/(app)/(company)/company/listings/[id]/applicants/components/applicant-actions";
import {
  AGE_BUCKETS,
  bucketOf,
  FOLLOWER_BUCKETS,
  RATE_BUCKETS,
} from "@/app/(app)/(company)/company/utils/filter-buckets";
import {
  Field,
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import { useStateFilter } from "@/components/common/state-city-fields";
import { VerifiedTick } from "@/components/common/verified-tick";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable } from "@/components/ui/data-table";
import {
  ArrowLeft,
  BookmarkCheck,
  CheckCircle2,
  Download,
  Filter,
  FilterX,
  Inbox,
  Search,
  Undo2,
  X,
  XCircle,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { OptionSelect } from "@/components/ui/select";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlState } from "@/hooks/use-url-state";
import type { Applicant, ApplicationStatus } from "@/lib/api/types";
import { formatCount, formatPaise, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useApplicants, useDeclineRemaining } from "@/services/applications";
import { useCsvExport, useCurrentSubscription } from "@/services/billing";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { useListing } from "@/services/listings";

const STATUS_TABS: {
  value: ApplicationStatus;
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    value: "APPLIED",
    label: "Applied",
    icon: <Inbox className="h-3.5 w-3.5" aria-hidden />,
  },
  {
    value: "SHORTLISTED",
    label: "Shortlisted",
    icon: <BookmarkCheck className="h-3.5 w-3.5" aria-hidden />,
  },
  {
    value: "SELECTED",
    label: "Selected",
    icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />,
  },
  {
    value: "DECLINED",
    label: "Declined",
    icon: <XCircle className="h-3.5 w-3.5" aria-hidden />,
  },
  {
    value: "WITHDRAWN",
    label: "Withdrawn",
    icon: <Undo2 className="h-3.5 w-3.5" aria-hidden />,
  },
];
const FILTERS = [
  "status",
  "role",
  "q",
  "audition",
  "verified",
  "city",
  "lang",
  "followers",
  "age",
  "gender",
  "rate",
] as const;
const PANEL = [
  "role",
  "audition",
  "verified",
  "city",
  "lang",
  "followers",
  "age",
  "gender",
  "rate",
] as const;

function Applicants() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const listing = useListing(id);
  const [filters, setFilters] = useUrlState(FILTERS);
  const [search, setSearch] = useState(filters.q);
  const q = useDebounce(search, 400);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const declineRemaining = useDeclineRemaining(id);

  const status = (filters.status || "APPLIED") as ApplicationStatus;
  const followers = bucketOf(FOLLOWER_BUCKETS, filters.followers);
  const age = bucketOf(AGE_BUCKETS, filters.age);
  const rate = bucketOf(RATE_BUCKETS, filters.rate);
  const list = useApplicants(id, {
    status,
    roleId: filters.role || undefined,
    q: q.trim().length >= 2 ? q.trim() : undefined,
    verified: filters.verified === "true" ? "true" : undefined,
    city: filters.city ? Number(filters.city) : undefined,
    languages: filters.lang || undefined,
    followersMin: followers?.min,
    followersMax: followers?.max,
    ageMin: age?.min,
    ageMax: age?.max,
    gender: (filters.gender || undefined) as
      | "MALE"
      | "FEMALE"
      | "OTHER"
      | undefined,
    rateMin: rate?.min,
    rateMax: rate?.max,
  });
  const catalog = useCatalog().data;
  const geo = useStateFilter(catalog?.cities ?? [], filters.city);
  const look = useMemo(() => catalogLookups(catalog), [catalog]);
  const active =
    PANEL.filter((key) => filters[key]).length + (filters.q ? 1 : 0);
  const plan = useCurrentSubscription();
  const exporter = useCsvExport(`/listings/${id}/applicants/export`);
  const canExport = plan.data?.entitlements.exports ?? false;
  const counts = list.firstPage?.counts;
  const roleNames = new Map(
    (listing.data?.roles ?? []).map((role) => [role.id, role.title]),
  );

  const rows = useMemo(
    () =>
      filters.audition === "yes"
        ? list.items.filter((row) => row.hasAudition)
        : list.items,
    [list.items, filters.audition],
  );

  const clearAll = () => {
    setSearch("");
    setFilters({
      q: "",
      ...Object.fromEntries(PANEL.map((key) => [key, ""])),
    } as Record<string, string>);
  };

  const columns = useMemo<ColumnDef<Applicant, unknown>[]>(
    () => [
      {
        id: "talent",
        header: "Talent",
        accessorFn: (row) => row.talent.displayName,
        cell: ({ row }) => (
          <div className="flex min-w-44 items-center gap-2.5">
            {row.original.talent.profilePhoto?.url ? (
              <MediaPreview
                media={row.original.talent.profilePhoto}
                variant="w320"
                className="h-9 w-9 shrink-0 rounded-full"
              />
            ) : (
              <NameAvatar name={row.original.talent.displayName} size="sm" />
            )}
            <div className="min-w-0">
              <p className="flex items-center gap-1 font-medium text-foreground">
                <span className="truncate">
                  {row.original.talent.stageName ||
                    row.original.talent.displayName}
                </span>
                {row.original.talent.kycVerified && <VerifiedTick />}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {[
                  row.original.talent.cityId !== null
                    ? look.city(row.original.talent.cityId)
                    : null,
                  row.original.talent.categoryCodes
                    .map(look.category)
                    .join(", ") || null,
                  row.original.talent.engagementRate !== null
                    ? `${row.original.talent.engagementRate}% eng.`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {(row.original.matchPercent !== null ||
                row.original.talent.kycVerified ||
                row.original.hasAudition) && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {row.original.matchPercent !== null && (
                    <Pill tone="brand">{row.original.matchPercent}% match</Pill>
                  )}
                  {row.original.talent.kycVerified && (
                    <Pill tone="success">KYC</Pill>
                  )}
                  {row.original.hasAudition && (
                    <Pill tone="warning">Audition</Pill>
                  )}
                </div>
              )}
            </div>
          </div>
        ),
      },
      ...(listing.data?.type === "CASTING"
        ? [
            {
              id: "role",
              header: "Role",
              accessorFn: (row: Applicant) =>
                roleNames.get(row.roleId ?? "") ?? "—",
            } satisfies ColumnDef<Applicant, unknown>,
          ]
        : [
            {
              id: "followers",
              header: "Followers",
              accessorFn: (row: Applicant) => row.talent.followersTotal,
              cell: ({ getValue }) => (
                <span className="tabular-nums">
                  {formatCount(getValue() as number)}
                </span>
              ),
            } satisfies ColumnDef<Applicant, unknown>,
          ]),
      {
        accessorKey: "quotePaise",
        header: "Quote",
        cell: ({ row }) => (
          <div>
            <p className="font-medium tabular-nums">
              {formatPaise(row.original.quotePaise)}
            </p>
            {row.original.pendingNegotiationPaise !== null && (
              <p className="text-[11px] font-semibold text-amber-700 uppercase dark:text-amber-400">
                Counter {formatPaise(row.original.pendingNegotiationPaise)}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => <StatusBadge status={getValue() as string} />,
      },
      {
        accessorKey: "createdAt",
        header: "Applied",
        cell: ({ getValue }) => (
          <span className="whitespace-nowrap text-muted-foreground">
            {formatRelative(getValue() as string)}
          </span>
        ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: ({ row }) => <ApplicantActions applicant={row.original} />,
      },
    ],
    [listing.data?.type, roleNames, look],
  );

  const headerActions = (
    <>
      <Button size="sm" variant="ghost" asChild>
        <Link href={`/company/listings/${id}` as Route}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Listing
        </Link>
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!canExport || exporter.isPending}
        title={
          canExport ? undefined : "Exports come with a Starter or Growth plan"
        }
        onClick={() => exporter.mutate()}
      >
        <Download className="h-3.5 w-3.5" aria-hidden />
        {exporter.isPending ? "Exporting…" : "Export"}
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => setConfirmDecline(true)}
        disabled={!counts || counts.APPLIED + counts.SHORTLISTED === 0}
      >
        <X className="h-3.5 w-3.5" aria-hidden />
        Decline remaining
      </Button>
    </>
  );

  return (
    <div className="space-y-4">
      <PageHeaderActions>{headerActions}</PageHeaderActions>
      <PageTitle
        title="Applicants"
        description={
          listing.data?.title
            ? `${listing.data.title}${list.firstPage ? ` · ${list.firstPage.reviewed} reviewed` : ""}${canExport ? "" : " · Exports come with a Starter or Growth plan"}`
            : undefined
        }
        actions={
          <div className="flex flex-wrap gap-2 lg:hidden">{headerActions}</div>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[16.5rem_minmax(0,1fr)]">
        <aside
          className={cn(
            "xl:sticky xl:top-14",
            !showFiltersMobile && "hidden xl:block",
          )}
        >
          <Section
            title="Filter applicants"
            bodyClassName="space-y-3 p-3.5"
            actions={
              active > 0 && (
                <Button size="sm" variant="ghost" onClick={clearAll}>
                  <FilterX className="h-3.5 w-3.5" /> Clear ({active})
                </Button>
              )
            }
          >
            <Field id="app-search" label="Name">
              <Input
                id="app-search"
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setFilters({ q: event.target.value });
                }}
                placeholder="Search by name"
                icon={<Search className="h-3.5 w-3.5" aria-hidden />}
              />
            </Field>
            {listing.data?.type === "CASTING" && (
              <Field id="app-role" label="Role">
                <OptionSelect
                  id="app-role"
                  value={filters.role}
                  onValueChange={(value) => setFilters({ role: value })}
                  options={[
                    { value: "", label: "All roles" },
                    ...(listing.data.roles ?? []).map((role) => ({
                      value: role.id,
                      label: role.title,
                    })),
                  ]}
                />
              </Field>
            )}
            <Field id="app-audition" label="Audition">
              <OptionSelect
                id="app-audition"
                value={filters.audition}
                onValueChange={(value) => setFilters({ audition: value })}
                options={[
                  { value: "", label: "Any audition" },
                  { value: "yes", label: "With audition video" },
                ]}
              />
            </Field>
            <Field id="app-verified" label="Verification">
              <OptionSelect
                id="app-verified"
                value={filters.verified}
                onValueChange={(value) => setFilters({ verified: value })}
                options={[
                  { value: "", label: "Any" },
                  { value: "true", label: "KYC verified only" },
                ]}
              />
            </Field>
            <Field id="app-state" label="State">
              <Combobox
                id="app-state"
                value={geo.stateCode}
                onValueChange={(value) => {
                  geo.setStateCode(value);
                  setFilters({ city: "" });
                }}
                options={geo.states}
                placeholder="Any state"
                searchPlaceholder="Search states"
                clearable
              />
            </Field>
            <Field id="app-city" label="City">
              <Combobox<number>
                id="app-city"
                value={filters.city ? Number(filters.city) : ""}
                onValueChange={(value) => setFilters({ city: String(value) })}
                options={geo.cities.map((c) => ({
                  value: c.id,
                  label: c.label,
                }))}
                placeholder="Any city"
                searchPlaceholder="Search cities"
                clearable
              />
            </Field>
            <Field id="app-lang" label="Language">
              <Combobox
                id="app-lang"
                value={filters.lang}
                onValueChange={(value) => setFilters({ lang: value })}
                options={(catalog?.languages ?? []).map((l) => ({
                  value: l.code,
                  label: l.label,
                }))}
                placeholder="Any language"
                searchPlaceholder="Search languages"
                clearable
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field id="app-age" label="Age">
                <OptionSelect
                  id="app-age"
                  value={filters.age}
                  onValueChange={(value) => setFilters({ age: value })}
                  options={[{ value: "", label: "Any" }, ...AGE_BUCKETS]}
                />
              </Field>
              <Field id="app-gender" label="Gender">
                <OptionSelect
                  id="app-gender"
                  value={filters.gender}
                  onValueChange={(value) => setFilters({ gender: value })}
                  options={[
                    { value: "", label: "Any" },
                    { value: "FEMALE", label: "Female" },
                    { value: "MALE", label: "Male" },
                    { value: "OTHER", label: "Other" },
                  ]}
                />
              </Field>
            </div>
            <Field id="app-followers" label="Followers">
              <OptionSelect
                id="app-followers"
                value={filters.followers}
                onValueChange={(value) => setFilters({ followers: value })}
                options={[
                  { value: "", label: "Any followers" },
                  ...FOLLOWER_BUCKETS,
                ]}
              />
            </Field>
            <Field id="app-rate" label="Quote / rate">
              <OptionSelect
                id="app-rate"
                value={filters.rate}
                onValueChange={(value) => setFilters({ rate: value })}
                options={[{ value: "", label: "Any rate" }, ...RATE_BUCKETS]}
              />
            </Field>
          </Section>
        </aside>

        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
            <TabBar
              label="Application status"
              className="max-sm:flex-wrap max-sm:overflow-visible"
              value={status}
              onChange={(value) => setFilters({ status: value })}
              items={STATUS_TABS.map((s) => ({
                value: s.value,
                label: s.label,
                icon: s.icon,
                count: counts?.[s.value],
              }))}
            />
            <Button
              size="sm"
              variant="outline"
              className="xl:hidden"
              onClick={() => setShowFiltersMobile((v) => !v)}
            >
              <Filter className="h-3.5 w-3.5" aria-hidden />
              Filters{active > 0 ? ` (${active})` : ""}
            </Button>
          </div>

          <DataTable
            caption="Applicants"
            mobileCards
            columns={columns}
            data={rows}
            isLoading={list.isLoading}
            error={list.error}
            onRetry={() => list.refetch()}
            hasMore={list.hasNextPage}
            isLoadingMore={list.isFetchingNextPage}
            onLoadMore={() => list.fetchNextPage()}
            getRowId={(row) => row.id}
            onRowClick={(row) =>
              router.push(`/company/applications/${row.id}` as Route)
            }
            empty={{
              title: "No applicants in this tab",
              description: "New applications arrive as notifications.",
              illustration: "people",
            }}
          />
        </div>
      </div>

      <ConfirmDialog
        open={confirmDecline}
        onOpenChange={setConfirmDecline}
        title="Decline all remaining applicants?"
        description="Everyone still Applied or Shortlisted is declined and notified. Selected talent are not affected."
        confirmLabel="Decline remaining"
        destructive
        loading={declineRemaining.isPending}
        onConfirm={async () => {
          await declineRemaining.mutateAsync();
          setConfirmDecline(false);
        }}
      />
    </div>
  );
}

export default function ApplicantsPage() {
  return (
    <Suspense>
      <Applicants />
    </Suspense>
  );
}
