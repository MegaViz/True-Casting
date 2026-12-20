"use client";

/** Listings moderation queue (UNDER_REVIEW oldest first) and other statuses with pagination. */
import type { ColumnDef } from "@tanstack/react-table";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Suspense, useMemo } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { AdminToolbar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { PageTitle } from "@/components/common/page-parts";
import { DataTable } from "@/components/ui/data-table";
import {
  Ban,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileEdit,
  Lock,
  XCircle,
} from "@/components/ui/icons";
import { OptionSelect } from "@/components/ui/select";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import { useUrlState } from "@/hooks/use-url-state";
import { useCursorPagination, usePaginationState } from "@/lib/api/hooks";
import type {
  AdminListingRow,
  ListingStatus,
  ListingType,
} from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format";
import { useAdminListings } from "@/services/admin";

const STATUSES = [
  {
    value: "UNDER_REVIEW",
    label: "Under review",
    icon: <Clock className="h-4 w-4" aria-hidden />,
  },
  {
    value: "LIVE",
    label: "Live",
    icon: <CheckCircle2 className="h-4 w-4" aria-hidden />,
  },
  {
    value: "REJECTED",
    label: "Rejected",
    icon: <XCircle className="h-4 w-4" aria-hidden />,
  },
  {
    value: "CLOSED",
    label: "Closed",
    icon: <Lock className="h-4 w-4" aria-hidden />,
  },
  {
    value: "COMPLETED",
    label: "Completed",
    icon: <CheckCheck className="h-4 w-4" aria-hidden />,
  },
  {
    value: "DRAFT",
    label: "Drafts",
    icon: <FileEdit className="h-4 w-4" aria-hidden />,
  },
  {
    value: "REMOVED",
    label: "Removed",
    icon: <Ban className="h-4 w-4" aria-hidden />,
  },
] as const;

function Queue() {
  const router = useRouter();
  const [params, setParams] = useUrlState(["status", "type"] as const);
  const status = (params.status || "UNDER_REVIEW") as ListingStatus;
  const paginationState = usePaginationState({ status, type: params.type });
  const list = useAdminListings({
    status,
    type: (params.type || undefined) as ListingType | undefined,
    limit: paginationState.pageSize,
  });
  const paged = useCursorPagination(list, paginationState);

  const columns = useMemo<ColumnDef<AdminListingRow, unknown>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Listing",
        cell: ({ row }) => (
          <div className="min-w-48 space-y-1">
            <p className="font-medium text-foreground">
              {row.original.title || "Untitled"}
            </p>
            <div className="flex flex-wrap gap-1">
              <Pill>
                {row.original.type === "COLLAB"
                  ? "Brand Collab"
                  : "Casting Call"}
              </Pill>
              {row.original.hasChildRoles && (
                <Pill tone="info">Child roles</Pill>
              )}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "companyName",
        header: "Company",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <span>{row.original.companyName}</span>
            {row.original.companyVerified ? (
              <Pill tone="success">verified</Pill>
            ) : (
              <Pill tone="warning">unverified</Pill>
            )}
          </div>
        ),
      },
      {
        accessorKey: "submittedAt",
        header: "Submitted",
        cell: ({ getValue }) => (
          <span className="text-xs tabular-nums text-muted-foreground">
            {formatDateTime(getValue() as string | null)}
          </span>
        ),
      },
      {
        accessorKey: "updatedAt",
        header: "Updated",
        cell: ({ getValue }) => (
          <span className="text-xs text-muted-foreground">
            {formatRelative(getValue() as string)}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => <StatusBadge status={getValue() as string} />,
      },
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <PageTitle
        title="Listings"
        description="Check each listing as talent will see it, with the company and disclosures, before it goes live."
      />

      <AdminToolbar
        hasActiveFilters={Boolean(params.type)}
        onResetFilters={() => setParams({ type: "" })}
        actions={
          <OptionSelect
            value={params.type}
            onValueChange={(value) => setParams({ type: value })}
            options={[
              { value: "", label: "All types" },
              { value: "COLLAB", label: "Brand Collabs" },
              { value: "CASTING", label: "Casting Calls" },
            ]}
            aria-label="Listing type"
            className="w-44"
          />
        }
      >
        <TabBar
          label="Listing status"
          items={STATUSES}
          value={status}
          onChange={(value) => setParams({ status: value })}
        />
      </AdminToolbar>

      <DataTable
        caption="Listings"
        columns={columns}
        data={paged.items}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => list.refetch()}
        pagination={paged.pagination}
        getRowId={(row) => row.id}
        onRowClick={(row) => router.push(`/admin/listings/${row.id}` as Route)}
        empty={{
          title: "Nothing in this queue",
          description: "No listings match the selected status and type.",
          illustration: "projects",
        }}
      />
    </div>
  );
}

export default function AdminListingsPage() {
  return (
    <RequirePermission permission="listings.moderate">
      <Suspense>
        <Queue />
      </Suspense>
    </RequirePermission>
  );
}
