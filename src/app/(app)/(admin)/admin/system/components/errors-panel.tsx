"use client";

import type { ColumnDef } from "@tanstack/react-table";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { AdminToolbar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { DefinitionList } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  RefreshCw,
} from "@/components/ui/icons";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import { useCursorPagination, usePaginationState } from "@/lib/api/hooks";
import { formatDateTime, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  type SystemErrorRow,
  useResolveSystemError,
  useSystemErrors,
} from "@/services/system-ops";

export function ErrorsPanel() {
  const [status, setStatus] = useState<"open" | "resolved">("open");
  const [source, setSource] = useState<"" | "API" | "JOB">("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [resolvingFp, setResolvingFp] = useState<string | null>(null);

  const pageState = usePaginationState({ status, source }, 25);
  const query = useSystemErrors({
    status,
    source: source || undefined,
    limit: pageState.pageSize,
  });
  const paged = useCursorPagination(query, pageState);
  const resolveMutation = useResolveSystemError();

  const columns: ColumnDef<SystemErrorRow, unknown>[] = [
    {
      id: "error",
      header: "Error",
      cell: ({ row }) => {
        const item = row.original;
        const expanded = expandedId === item.fingerprint;
        return (
          <div className="flex min-w-0 items-start gap-2">
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={`${expanded ? "Collapse" : "Expand"} details for ${item.name}`}
              onClick={(e) => {
                e.stopPropagation();
                setExpandedId((curr) =>
                  curr === item.fingerprint ? null : item.fingerprint,
                );
              }}
              className="mt-0.5 shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-foreground">
                  {item.name}
                </span>
                {item.code && (
                  <span className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                    {item.code}
                  </span>
                )}
              </div>
              <p className="line-clamp-1 max-w-md text-xs text-muted-foreground">
                {item.message}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "source",
      header: "Source",
      cell: ({ row }) => (
        <Pill tone={row.original.source === "JOB" ? "warning" : "info"}>
          {row.original.source}
        </Pill>
      ),
    },
    {
      accessorKey: "location",
      header: "Location",
      cell: ({ row }) => (
        <span className="block max-w-52 truncate font-mono text-xs text-muted-foreground">
          {row.original.location}
        </span>
      ),
    },
    {
      accessorKey: "count",
      header: "Hits",
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums text-foreground">
          {row.original.count.toLocaleString("en-IN")}
        </span>
      ),
    },
    {
      accessorKey: "lastSeenAt",
      header: "Last seen",
      cell: ({ row }) => (
        <span
          title={formatDateTime(row.original.lastSeenAt)}
          className="whitespace-nowrap text-xs tabular-nums text-muted-foreground"
        >
          {formatRelative(row.original.lastSeenAt)}
        </span>
      ),
    },
    {
      id: "action",
      header: "",
      cell: ({ row }) => {
        const item = row.original;
        if (item.resolvedAt) {
          return (
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              Resolved {formatRelative(item.resolvedAt)}
            </span>
          );
        }
        const pending =
          resolveMutation.isPending && resolvingFp === item.fingerprint;
        return (
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="outline"
              loading={pending}
              disabled={resolveMutation.isPending && !pending}
              onClick={(e) => {
                e.stopPropagation();
                setResolvingFp(item.fingerprint);
                resolveMutation.mutate(item.fingerprint, {
                  onSettled: () => setResolvingFp(null),
                });
              }}
            >
              <Check className="h-3.5 w-3.5" aria-hidden />
              Resolve
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <AdminToolbar
        hasActiveFilters={status !== "open" || source !== ""}
        onResetFilters={() => {
          setStatus("open");
          setSource("");
        }}
        actions={
          <Button
            size="sm"
            variant="outline"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            Refresh
          </Button>
        }
      >
        <TabBar
          label="Error status"
          size="sm"
          value={status}
          onChange={(next) => {
            setStatus(next);
            setExpandedId(null);
          }}
          items={[
            { value: "open", label: "Open" },
            { value: "resolved", label: "Resolved" },
          ]}
        />
        <OptionSelect
          value={source}
          onValueChange={(value) => setSource(value as "" | "API" | "JOB")}
          options={[
            { value: "", label: "Every source" },
            { value: "API", label: "API requests" },
            { value: "JOB", label: "Background jobs" },
          ]}
          aria-label="Error source"
          className="sm:w-44"
        />
      </AdminToolbar>

      <DataTable
        caption="Grouped server errors"
        columns={columns}
        data={paged.items}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        pagination={paged.pagination}
        getRowId={(row) => row.fingerprint}
        expandedRowId={expandedId}
        onRowClick={(row) =>
          setExpandedId((curr) =>
            curr === row.fingerprint ? null : row.fingerprint,
          )
        }
        renderExpandedRow={(row) => (
          <div className="space-y-3 rounded-lg border border-border/80 bg-background p-3.5">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Scrubbed error message
              </p>
              <p className="mt-0.5 break-words font-mono text-xs text-foreground">
                {row.message}
              </p>
            </div>
            <DefinitionList
              items={[
                {
                  label: "Location",
                  value: (
                    <span className="font-mono text-xs">{row.location}</span>
                  ),
                },
                {
                  label: "Fingerprint",
                  value: (
                    <span className="font-mono text-xs">{row.fingerprint}</span>
                  ),
                },
                {
                  label: "First seen",
                  value: formatDateTime(row.firstSeenAt),
                },
                {
                  label: "Last seen",
                  value: formatDateTime(row.lastSeenAt),
                },
                {
                  label: "Last request ID",
                  value: row.lastRequestId ? (
                    <Link
                      href={
                        `/admin/audit?requestId=${encodeURIComponent(row.lastRequestId)}` as Route
                      }
                      className={cn(
                        "inline-flex items-center gap-1 font-mono text-xs text-brand underline-offset-2 hover:underline",
                      )}
                    >
                      {row.lastRequestId}
                      <ExternalLink className="h-3 w-3" aria-hidden />
                    </Link>
                  ) : (
                    "—"
                  ),
                },
              ]}
            />
          </div>
        )}
        empty={{
          title:
            status === "open"
              ? "No unresolved server errors"
              : "No resolved errors yet",
          description:
            status === "open"
              ? "Errors captured by the API or worker are grouped here by fingerprint."
              : "Errors you mark as resolved will appear here unless they happen again.",
          illustration: "records",
        }}
      />
    </div>
  );
}
