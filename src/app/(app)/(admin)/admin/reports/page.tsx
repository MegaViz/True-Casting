"use client";

/** Report queue: priority (minor safety first), then oldest; filters by status, source, and pagination. */
import type { ColumnDef } from "@tanstack/react-table";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { AdminToolbar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { PriorityPill } from "@/app/(app)/(admin)/admin/reports/components/priority-pill";
import { PageTitle } from "@/components/common/page-parts";
import { DataTable } from "@/components/ui/data-table";
import { Flag, Search, ShieldAlert } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlState } from "@/hooks/use-url-state";
import { useCursorPagination, usePaginationState } from "@/lib/api/hooks";
import type { Report, ReportStatus } from "@/lib/api/types";
import { formatRelative, humanize } from "@/lib/format";
import { useAdminDashboard, useAdminReports } from "@/services/admin";

const USER_SOURCES = "CHAT,PROFILE,LISTING";

function Queue() {
  const router = useRouter();
  const [params, setParams] = useUrlState([
    "status",
    "source",
    "priority",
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

  const sort = (
    ["newest", "oldest"].includes(params.sort) ? params.sort : "priority"
  ) as "priority" | "newest" | "oldest";
  const dashboard = useAdminDashboard();
  const counts = dashboard.data?.openReportsByPriority;
  const high = (counts?.P0 ?? 0) + (counts?.P1 ?? 0);
  const dashboardSourceCounts = dashboard.data?.openReportsBySource;
  // Open on User reports when Auto-flagged chats is empty and user reports are waiting.
  const defaultSource =
    dashboardSourceCounts &&
    dashboardSourceCounts.autoFlag === 0 &&
    dashboardSourceCounts.user > 0
      ? USER_SOURCES
      : "AUTO_FLAG";
  // The highlighted tab and the list always agree, also without a source in the URL.
  const source = params.source || defaultSource;
  const flagged = source === "AUTO_FLAG";

  const paginationState = usePaginationState({
    status: params.status,
    source,
    q: params.q,
    sort,
    priority: params.priority,
  });

  const list = useAdminReports({
    status: (params.status || undefined) as ReportStatus | "ALL" | undefined,
    source,
    q: params.q.trim().length >= 2 ? params.q.trim() : undefined,
    sort,
    priority: params.priority === "" ? undefined : Number(params.priority),
    limit: paginationState.pageSize,
  });
  const paged = useCursorPagination(list, paginationState);
  const tabCounts = list.data?.pages[0]?.counts ?? dashboardSourceCounts;

  const hasActiveFilters =
    Boolean(params.q.trim()) ||
    Boolean(params.status) ||
    Boolean(params.priority) ||
    sort !== "priority" ||
    (!flagged && source !== USER_SOURCES);

  const columns = useMemo<ColumnDef<Report, unknown>[]>(
    () => [
      {
        accessorKey: "priority",
        header: "Priority",
        cell: ({ getValue }) => (
          <PriorityPill priority={getValue() as number} />
        ),
      },
      {
        id: "case",
        header: "Case",
        cell: ({ row }) => (
          <div className="min-w-40">
            <p className="font-medium text-foreground">
              {row.original.targetLabel ?? humanize(row.original.targetType)}
            </p>
            <p className="font-mono text-[11px] text-muted-foreground">
              {row.original.id.slice(0, 8).toUpperCase()}
            </p>
          </div>
        ),
      },
      {
        id: "details",
        header: "Details",
        cell: ({ row }) => (
          <div className="max-w-72">
            <p className="font-medium">{humanize(row.original.reason)}</p>
            {row.original.excerpt && (
              <p className="truncate text-xs text-muted-foreground">
                {row.original.excerpt}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "source",
        header: "Source",
        cell: ({ getValue }) => (
          <span className="text-muted-foreground">
            {humanize(getValue() as string)}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => <StatusBadge status={getValue() as string} />,
      },
      {
        accessorKey: "createdAt",
        header: "Reported",
        cell: ({ getValue }) => (
          <span className="text-xs text-muted-foreground">
            {formatRelative(getValue() as string)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <PageTitle
        title="Reports & flags"
        meta={high > 0 && <Pill tone="danger">{high} high priority</Pill>}
        description="Open and in-review reports, highest priority first. Chat context opens decrypted and every read is audited."
      />

      <TabBar
        label="Report type"
        value={flagged ? "flagged" : "user"}
        onChange={(value) =>
          setParams({
            source: value === "flagged" ? "AUTO_FLAG" : USER_SOURCES,
          })
        }
        items={[
          {
            value: "flagged",
            label: "Auto-flagged chats",
            count: tabCounts?.autoFlag,
            icon: <ShieldAlert className="h-4 w-4" aria-hidden />,
          },
          {
            value: "user",
            label: "User reports",
            count: tabCounts?.user,
            icon: <Flag className="h-4 w-4" aria-hidden />,
          },
        ]}
      />

      <AdminToolbar
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setText("");
          setParams({
            q: "",
            status: "",
            priority: "",
            sort: "priority",
            source: flagged ? "AUTO_FLAG" : USER_SOURCES,
          });
        }}
      >
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Case id, reason or name"
          aria-label="Search reports"
          icon={<Search className="h-4 w-4" aria-hidden />}
          wrapperClassName="w-full sm:w-64"
        />
        <OptionSelect
          value={sort}
          onValueChange={(value) => setParams({ sort: value })}
          options={[
            { value: "priority", label: "Highest priority" },
            { value: "newest", label: "Newest first" },
            { value: "oldest", label: "Oldest first" },
          ]}
          aria-label="Sort"
          className="sm:w-44"
        />
        <OptionSelect
          value={params.status}
          onValueChange={(value) => setParams({ status: value })}
          options={[
            { value: "", label: "Open + in review" },
            { value: "OPEN", label: "Open" },
            { value: "IN_REVIEW", label: "In review" },
            { value: "RESOLVED", label: "Resolved" },
            { value: "ALL", label: "All statuses" },
          ]}
          aria-label="Status"
          className="sm:w-40"
        />
        {!flagged && (
          <OptionSelect
            value={source}
            onValueChange={(value) => setParams({ source: value })}
            options={[
              { value: USER_SOURCES, label: "All sources" },
              { value: "CHAT", label: "Chat" },
              { value: "PROFILE", label: "Profile" },
              { value: "LISTING", label: "Listing" },
            ]}
            aria-label="Source"
            className="sm:w-36"
          />
        )}
        <OptionSelect
          value={params.priority}
          onValueChange={(value) => setParams({ priority: value })}
          options={[
            { value: "", label: "All priorities" },
            { value: "0", label: "P0 (minor safety)" },
            { value: "1", label: "P1" },
            { value: "2", label: "P2" },
          ]}
          aria-label="Priority"
          className="sm:w-44"
        />
      </AdminToolbar>

      <DataTable
        caption="Reports"
        columns={columns}
        data={paged.items}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => list.refetch()}
        pagination={paged.pagination}
        getRowId={(row) => row.id}
        onRowClick={(row) => router.push(`/admin/reports/${row.id}` as Route)}
        empty={{
          title: "No reports here",
          description: "No reports match the current filters.",
          illustration: "reports",
        }}
      />
    </div>
  );
}

export default function ReportsPage() {
  return (
    <RequirePermission permission="reports.resolve">
      <Suspense>
        <Queue />
      </Suspense>
    </RequirePermission>
  );
}
