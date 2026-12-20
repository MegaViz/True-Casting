"use client";

/** One member's activity across the web and the apps, newest first (audited) with pagination. */
import type { ColumnDef } from "@tanstack/react-table";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Section } from "@/components/common/page-parts";
import { DataTable } from "@/components/ui/data-table";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { useCursorPagination, usePaginationState } from "@/lib/api/hooks";
import { formatDateTime, humanize } from "@/lib/format";
import {
  ACTIVITY_KINDS,
  type MemberActivity,
  useMemberActivity,
} from "@/services/platform";

export function MemberActivityLog({ memberId }: { memberId: string }) {
  const [kind, setKind] = useState("");
  const paginationState = usePaginationState({ memberId, kind });
  const activity = useMemberActivity(
    memberId,
    kind || undefined,
    paginationState.pageSize,
  );
  const paged = useCursorPagination(activity, paginationState);

  const columns = useMemo<ColumnDef<MemberActivity, unknown>[]>(
    () => [
      {
        accessorKey: "kind",
        header: "Type",
        cell: ({ getValue }) => <Pill>{humanize(getValue() as string)}</Pill>,
      },
      {
        accessorKey: "title",
        header: "Event",
        cell: ({ row }) => (
          <div className="min-w-44">
            {row.original.href ? (
              <Link
                href={row.original.href as Route}
                className="font-medium hover:underline"
              >
                {row.original.title}
              </Link>
            ) : (
              <span className="font-medium">{row.original.title}</span>
            )}
            {row.original.detail && (
              <p className="text-xs text-muted-foreground">
                {row.original.detail}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "at",
        header: "When",
        cell: ({ getValue }) => (
          <span className="text-xs tabular-nums text-muted-foreground whitespace-nowrap">
            {formatDateTime(getValue() as string)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <Section
      title="Activity"
      description="Message contents are never shown here. Daily activity is kept for 400 days."
      actions={
        <OptionSelect
          value={kind}
          onValueChange={setKind}
          options={[
            { value: "", label: "Everything" },
            ...ACTIVITY_KINDS.map((k) => ({ value: k, label: humanize(k) })),
          ]}
          aria-label="Kind of activity"
          className="w-40"
        />
      }
      bodyClassName="p-0"
    >
      <DataTable
        caption="Member activity"
        columns={columns}
        data={paged.items}
        isLoading={activity.isLoading}
        error={activity.error}
        onRetry={() => activity.refetch()}
        pagination={paged.pagination}
        getRowId={(row) => row.key}
        className="[&>div]:rounded-none [&>div]:border-0"
        empty={{ title: "No activity recorded", illustration: "records" }}
      />
    </Section>
  );
}
