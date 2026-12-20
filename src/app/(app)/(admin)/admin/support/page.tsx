"use client";

/** Support inbox: Open, Waiting and Resolved; priority (paid plans) first, with pagination. */
import type { ColumnDef } from "@tanstack/react-table";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { AdminToolbar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { PageTitle } from "@/components/common/page-parts";
import { DataTable } from "@/components/ui/data-table";
import { Search } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlState } from "@/hooks/use-url-state";
import { useCursorPagination, usePaginationState } from "@/lib/api/hooks";
import { formatRelative, humanize } from "@/lib/format";
import {
  type StaffSupportThread,
  SUPPORT_CATEGORIES,
  type SupportCategory,
  type SupportStatus,
  useSupportInbox,
} from "@/services/support";

const CATEGORY_OPTIONS = [
  { value: "", label: "All topics" },
  ...SUPPORT_CATEGORIES,
  { value: "APPEAL", label: "Appeals" },
];

function Inbox() {
  const router = useRouter();
  const [params, setParams] = useUrlState([
    "status",
    "category",
    "priority",
    "assigned",
    "q",
  ] as const);
  const [text, setText] = useState(params.q);
  const q = useDebounce(text, 400);
  useEffect(() => {
    if (q !== params.q) setParams({ q });
  }, [q, params.q, setParams]);
  useEffect(() => {
    setText(params.q);
  }, [params.q]);

  const status = (
    ["WAITING_USER", "RESOLVED"].includes(params.status)
      ? params.status
      : "OPEN"
  ) as SupportStatus;

  const paginationState = usePaginationState({
    status,
    category: params.category,
    priority: params.priority,
    assigned: params.assigned,
    q: params.q,
  });

  const inbox = useSupportInbox({
    status,
    category: (params.category || undefined) as SupportCategory | undefined,
    priority: params.priority === "true" ? "true" : undefined,
    assigned: (params.assigned || undefined) as "me" | "none" | undefined,
    q: params.q.trim().length >= 2 ? params.q.trim() : undefined,
    limit: paginationState.pageSize,
  });
  const paged = useCursorPagination(inbox, paginationState);

  const hasActiveFilters = Boolean(
    params.q.trim() || params.category || params.assigned || params.priority,
  );

  const columns = useMemo<ColumnDef<StaffSupportThread, unknown>[]>(
    () => [
      {
        id: "subject",
        header: "Conversation",
        cell: ({ row }) => (
          <div className="min-w-48">
            <p className="flex items-center gap-1.5 font-medium text-foreground">
              {row.original.subject}
              {row.original.unread > 0 && (
                <Pill tone="danger">{row.original.unread} new</Pill>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {row.original.category === "APPEAL"
                ? "Appeal"
                : (SUPPORT_CATEGORIES.find(
                    (c) => c.value === row.original.category,
                  )?.label ?? humanize(row.original.category))}
            </p>
          </div>
        ),
      },
      {
        id: "member",
        header: "Member",
        cell: ({ row }) => (
          <div>
            <p className="font-medium">{row.original.member.name}</p>
            <p className="text-xs text-muted-foreground">
              {humanize(row.original.member.accountType)} ·{" "}
              {humanize(row.original.member.status)}
            </p>
          </div>
        ),
      },
      {
        id: "priority",
        header: "Priority",
        cell: ({ row }) =>
          row.original.priority ? (
            <Pill tone="warning">Priority</Pill>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: "assigned",
        header: "Assigned",
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.assignedTo ? "Assigned" : "Unassigned"}
          </span>
        ),
      },
      {
        accessorKey: "lastMessageAt",
        header: "Last message",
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
        title="Support inbox"
        description="Questions and appeals from talent and companies. Opening a conversation is audited."
      />
      <TabBar
        label="Status"
        value={status}
        onChange={(value) => setParams({ status: value })}
        items={[
          { value: "OPEN", label: "Open" },
          { value: "WAITING_USER", label: "Waiting for member" },
          { value: "RESOLVED", label: "Resolved" },
        ]}
      />
      <AdminToolbar
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setText("");
          setParams({ q: "", category: "", assigned: "", priority: "" });
        }}
      >
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Subject, member or company"
          aria-label="Search conversations"
          icon={<Search className="h-4 w-4" aria-hidden />}
          wrapperClassName="w-full sm:w-64"
        />
        <OptionSelect
          value={params.category}
          onValueChange={(value) => setParams({ category: value })}
          options={CATEGORY_OPTIONS}
          aria-label="Topic"
          className="sm:w-48"
        />
        <OptionSelect
          value={params.assigned}
          onValueChange={(value) => setParams({ assigned: value })}
          options={[
            { value: "", label: "Anyone" },
            { value: "me", label: "Assigned to me" },
            { value: "none", label: "Unassigned" },
          ]}
          aria-label="Assigned"
          className="sm:w-44"
        />
        <OptionSelect
          value={params.priority}
          onValueChange={(value) => setParams({ priority: value })}
          options={[
            { value: "", label: "All plans" },
            { value: "true", label: "Priority only" },
          ]}
          aria-label="Priority"
          className="sm:w-40"
        />
      </AdminToolbar>
      <DataTable
        caption="Support conversations"
        columns={columns}
        data={paged.items}
        isLoading={inbox.isLoading}
        error={inbox.error}
        onRetry={() => inbox.refetch()}
        pagination={paged.pagination}
        getRowId={(row) => row.id}
        onRowClick={(row) => router.push(`/admin/support/${row.id}` as Route)}
        empty={{
          title: "No conversations here",
          description: "No support threads match the current filters.",
          illustration: "tasks",
        }}
      />
    </div>
  );
}

export default function SupportInboxPage() {
  return (
    <RequirePermission permission="support.manage">
      <Suspense>
        <Inbox />
      </Suspense>
    </RequirePermission>
  );
}
