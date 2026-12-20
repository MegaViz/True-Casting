"use client";

/** Verification queues: search, status, sort, and cursor pagination with rows-per-page selector. */
import type { ColumnDef } from "@tanstack/react-table";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { AdminToolbar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { ReviewTimer } from "@/app/(app)/(admin)/admin/verifications/components/review-timer";
import { PageTitle } from "@/components/common/page-parts";
import { DataTable } from "@/components/ui/data-table";
import {
  Building2,
  IdCard,
  Search,
  ShieldCheck,
  UserCheck,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlState } from "@/hooks/use-url-state";
import { useCursorPagination, usePaginationState } from "@/lib/api/hooks";
import type {
  CompanyVerificationQueueItem,
  KycQueueItem,
  MinorQueueItem,
  RepresentativeQueueItem,
  VerificationQueueItem,
  VerificationType,
} from "@/lib/api/types";
import { formatDateTime, humanize } from "@/lib/format";
import { docLabel, verificationRef } from "@/lib/verification";
import { useAdminDashboard, useVerificationQueue } from "@/services/admin";
import { catalogLookups, useCatalog } from "@/services/catalog";

const TYPES = [
  {
    value: "companies",
    label: "Companies",
    icon: <Building2 className="h-4 w-4" aria-hidden />,
  },
  {
    value: "kyc",
    label: "Talent KYC",
    icon: <IdCard className="h-4 w-4" aria-hidden />,
  },
  {
    value: "minors",
    label: "Minors",
    icon: <ShieldCheck className="h-4 w-4" aria-hidden />,
  },
  {
    value: "representatives",
    label: "Representative ID",
    icon: <UserCheck className="h-4 w-4" aria-hidden />,
  },
] as const;

const STATUSES = [
  { value: "PENDING", label: "Pending" },
  { value: "ALL", label: "All statuses" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

function submittedAt(row: VerificationQueueItem): string {
  return "consentedAt" in row ? row.consentedAt : row.submittedAt;
}

function rowId(row: VerificationQueueItem): string {
  return "id" in row ? row.id : row.talentId;
}

function Queue() {
  const router = useRouter();
  const [params, setParams] = useUrlState([
    "type",
    "status",
    "q",
    "sort",
  ] as const);
  const [text, setText] = useState(params.q);
  const q = useDebounce(text, 400);
  useEffect(() => {
    if (q !== params.q) setParams({ q });
  }, [q, params.q, setParams]);
  useEffect(() => {
    setText(params.q);
  }, [params.q]);

  const type = (
    TYPES.some((t) => t.value === params.type) ? params.type : "companies"
  ) as VerificationType;
  const statusParam = params.status || "PENDING";
  const sort = params.sort === "newest" ? "newest" : "oldest";

  const paginationState = usePaginationState({
    type,
    status: statusParam,
    q: params.q,
    sort,
  });

  const queue = useVerificationQueue(type, {
    status:
      statusParam === "ALL"
        ? undefined
        : (statusParam as "PENDING" | "APPROVED" | "REJECTED"),
    q: params.q.trim().length >= 2 ? params.q.trim() : undefined,
    sort,
    limit: paginationState.pageSize,
  });
  const paged = useCursorPagination(queue, paginationState);
  // Kept-previous rows from another tab have a different shape: never render them with this tab's columns (QA B_035).
  const loadedType = useRef(type);
  if (!queue.isPlaceholderData) loadedType.current = type;
  const otherTypeRows = loadedType.current !== type;

  const dashboard = useAdminDashboard();
  const catalog = useCatalog().data;
  const lookups = useMemo(() => catalogLookups(catalog), [catalog]);
  const pending =
    type === "representatives"
      ? null
      : (dashboard.data?.pendingVerifications[type] ?? null);

  const hasActiveFilters =
    Boolean(params.q.trim()) || statusParam !== "PENDING" || sort !== "oldest";

  const columns = useMemo<ColumnDef<VerificationQueueItem, unknown>[]>(() => {
    const ref: ColumnDef<VerificationQueueItem, unknown> = {
      id: "ref",
      header: "Verification ID",
      cell: ({ row }) => (
        <span className="font-mono text-xs text-muted-foreground">
          {verificationRef(rowId(row.original))}
        </span>
      ),
    };
    const submitted: ColumnDef<VerificationQueueItem, unknown> = {
      id: "submitted",
      header: "Submitted",
      cell: ({ row }) => (
        <span className="text-xs tabular-nums text-muted-foreground">
          {formatDateTime(submittedAt(row.original))}
        </span>
      ),
    };
    const documents: ColumnDef<VerificationQueueItem, unknown> = {
      id: "documents",
      header: "Documents",
      cell: ({ row }) => {
        const r = row.original;
        if ("documentsRequired" in r)
          return (
            <span className="tabular-nums">
              {r.documentsCount} of {r.documentsRequired}
            </span>
          );
        if ("hasSelfie" in r)
          return (
            <span className="tabular-nums">
              {r.documentsCount}
              {r.hasSelfie ? " + selfie" : ""}
            </span>
          );
        return <span className="tabular-nums">{r.documentsCount}</span>;
      },
    };
    const state: ColumnDef<VerificationQueueItem, unknown> = {
      id: "status",
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    };
    const timer: ColumnDef<VerificationQueueItem, unknown> = {
      id: "timer",
      header: "24h timer",
      cell: ({ row }) =>
        row.original.status === "PENDING" ||
        row.original.status === "UNDER_REVIEW" ? (
          <ReviewTimer submittedAt={submittedAt(row.original)} />
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    };
    const name = (
      header: string,
      get: (row: VerificationQueueItem) => string,
    ): ColumnDef<VerificationQueueItem, unknown> => ({
      id: "name",
      header,
      cell: ({ row }) => {
        const value = get(row.original) || "—";
        return (
          <span
            title={value !== "—" ? value : undefined}
            className="block max-w-[14rem] truncate font-medium text-foreground"
          >
            {value}
          </span>
        );
      },
    });
    const profileType = (
      get: (row: VerificationQueueItem) => string,
    ): ColumnDef<VerificationQueueItem, unknown> => ({
      id: "profileType",
      header: "Profile type",
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {get(row.original) || "—"}
        </span>
      ),
    });
    if (type === "companies")
      return [
        ref,
        name("Name", (r) => (r as CompanyVerificationQueueItem).companyName),
        profileType((r) => {
          const code = (r as CompanyVerificationQueueItem).categoryCode;
          return code ? lookups.category(code) : "";
        }),
        submitted,
        documents,
        state,
        timer,
      ];
    if (type === "kyc")
      return [
        ref,
        name("Name", (r) => (r as KycQueueItem).name),
        profileType((r) =>
          (r as KycQueueItem).categoryCodes.map(lookups.category).join(", "),
        ),
        {
          id: "doc",
          header: "KYC document",
          cell: ({ row }) => {
            const r = row.original as KycQueueItem;
            return `${humanize(r.subject)}: ${docLabel(r.docType, r.idLast4)}`;
          },
        },
        submitted,
        documents,
        state,
        timer,
      ];
    if (type === "minors")
      return [
        ref,
        name("Name", (r) => {
          const m = r as MinorQueueItem;
          return m.age === null ? m.childName : `${m.childName}, ${m.age}`;
        }),
        profileType((r) => {
          const m = r as MinorQueueItem;
          return `${m.guardianName} (${humanize(m.relationship)})`;
        }),
        submitted,
        documents,
        state,
        timer,
      ];
    return [
      ref,
      name("Name", (r) => {
        const rep = r as RepresentativeQueueItem;
        return rep.representativeName
          ? `${rep.representativeName}, ${rep.companyName}`
          : rep.companyName;
      }),
      profileType((r) => {
        const rep = r as RepresentativeQueueItem;
        return docLabel(rep.docType, rep.idLast4);
      }),
      submitted,
      documents,
      state,
      timer,
    ];
  }, [type, lookups]);

  return (
    <div className="space-y-4">
      <PageTitle
        title="Verifications"
        meta={
          pending !== null ? (
            <Pill tone={pending > 0 ? "warning" : "neutral"}>
              {pending} pending
            </Pill>
          ) : null
        }
        description="The review target is 24 hours. Every document view is audited."
      />

      <TabBar
        label="Verification type"
        items={TYPES}
        value={type}
        onChange={(value) => setParams({ type: value })}
      />

      <AdminToolbar
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setText("");
          setParams({ q: "", status: "PENDING", sort: "oldest" });
        }}
      >
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={
            type === "companies" ? "Company, GSTIN or VRF id" : "Name or VRF id"
          }
          aria-label="Search verifications"
          icon={<Search className="h-4 w-4" aria-hidden />}
          wrapperClassName="w-full sm:w-72"
        />
        <OptionSelect
          value={statusParam}
          onValueChange={(value) => setParams({ status: value })}
          options={STATUSES}
          aria-label="Status"
          className="sm:w-40"
        />
        <OptionSelect
          value={sort}
          onValueChange={(value) => setParams({ sort: value })}
          options={[
            { value: "oldest", label: "Timer ending soonest" },
            { value: "newest", label: "Newest first" },
          ]}
          aria-label="Sort"
          className="sm:w-52"
        />
      </AdminToolbar>

      <DataTable
        caption="Verification queue"
        columns={columns}
        data={otherTypeRows ? [] : paged.items}
        isLoading={queue.isLoading || otherTypeRows}
        error={queue.error}
        onRetry={() => queue.refetch()}
        pagination={paged.pagination}
        getRowId={rowId}
        onRowClick={(row) =>
          router.push(`/admin/verifications/${type}/${rowId(row)}` as Route)
        }
        empty={{
          title: "Queue is clear",
          description: "No verifications match the current filters.",
          illustration: "tasks",
        }}
      />
    </div>
  );
}

export default function VerificationsPage() {
  return (
    <RequirePermission permission="verifications.review">
      <Suspense>
        <Queue />
      </Suspense>
    </RequirePermission>
  );
}
