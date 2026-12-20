"use client";

/** Users: Talent, Companies and Suspended accounts with aligned filters, pagination, and CSV export. */
import type { ColumnDef } from "@tanstack/react-table";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  RequirePermission,
  useAdminPermissions,
} from "@/app/(app)/(admin)/admin/components/admin-context";
import { AdminToolbar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { PageHeaderActions, PageTitle } from "@/components/common/page-parts";
import { useStateFilter } from "@/components/common/state-city-fields";
import { MemberChatDrawer } from "@/components/common/support/team-chat";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DataTable } from "@/components/ui/data-table";
import {
  Ban,
  Building2,
  Download,
  MessageSquare,
  Search,
  Users as UsersIcon,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlState } from "@/hooks/use-url-state";
import {
  compactQuery,
  useCursorPagination,
  usePaginationState,
} from "@/lib/api/hooks";
import type { AdminUserRow } from "@/lib/api/types";
import { downloadCsv, toCsv } from "@/lib/csv";
import {
  formatDate,
  formatDateTime,
  formatRelative,
  humanize,
  maskPhone,
} from "@/lib/format";
import {
  type AdminUserFilters,
  EXPORT_LIMIT,
  fetchAllPages,
  useAdminUsers,
} from "@/services/admin";
import { catalogLookups, useCatalog } from "@/services/catalog";

type Tab = "TALENT" | "COMPANY" | "SUSPENDED";

function Users() {
  const router = useRouter();
  const { can } = useAdminPermissions();
  const [recipient, setRecipient] = useState<AdminUserRow | null>(null);
  const chat: ColumnDef<AdminUserRow, unknown> = {
    id: "chat",
    header: "Chat",
    enableSorting: false,
    cell: ({ row }) => (
      <button
        type="button"
        aria-label={`Message ${row.original.name}`}
        className="grid size-9 place-items-center rounded-xl bg-brand/10 text-brand transition-colors hover:bg-brand hover:text-brand-foreground disabled:opacity-40"
        disabled={!["ACTIVE", "SUSPENDED"].includes(row.original.status)}
        onKeyDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          setRecipient(row.original);
        }}
      >
        <MessageSquare className="size-4" aria-hidden />
      </button>
    ),
  };
  const [params, setParams] = useUrlState([
    "q",
    "type",
    "status",
    "city",
    "verified",
  ] as const);
  const [text, setText] = useState(params.q);
  const q = useDebounce(text, 400);
  useEffect(() => {
    if (q !== params.q) setParams({ q });
  }, [q, params.q, setParams]);
  useEffect(() => {
    setText(params.q);
  }, [params.q]);

  const catalog = useCatalog().data;
  const geo = useStateFilter(catalog?.cities ?? [], params.city);
  const look = useMemo(() => catalogLookups(catalog), [catalog]);
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const tab = (
    ["TALENT", "COMPANY", "SUSPENDED"].includes(params.type)
      ? params.type
      : "TALENT"
  ) as Tab;

  const baseFilters: AdminUserFilters = {
    q: params.q.trim().length >= 2 ? params.q.trim() : undefined,
    type: tab === "SUSPENDED" ? undefined : tab,
    status: tab === "SUSPENDED" ? params.status || "SUSPENDED" : undefined,
    city: params.city ? Number(params.city) : undefined,
    verified:
      params.verified === "true" || params.verified === "false"
        ? params.verified
        : undefined,
  };

  const paginationState = usePaginationState(baseFilters);
  const list = useAdminUsers({
    ...baseFilters,
    limit: paginationState.pageSize,
  });
  const paged = useCursorPagination(list, paginationState);

  const hasActiveFilters =
    Boolean(params.q.trim()) ||
    Boolean(params.city) ||
    Boolean(params.verified) ||
    (tab === "SUSPENDED" &&
      Boolean(params.status) &&
      params.status !== "SUSPENDED");

  const exportCsv = async () => {
    setExporting(true);
    setExportNote(null);
    try {
      const { items, capped } = await fetchAllPages<AdminUserRow>(
        "/admin/users",
        compactQuery({ ...baseFilters }) as Record<string, string>,
      );
      const rows = items.map((u) => [
        u.name,
        u.email ?? "",
        u.role !== "member" ? u.role : (u.accountType ?? ""),
        u.status,
        look.city(u.talent?.cityId ?? u.company?.cityId),
        u.talent
          ? u.talent.categoryCodes.map(look.category).join("; ")
          : u.company?.categoryCode
            ? look.category(u.company.categoryCode)
            : "",
        u.talent?.badges.join("; ") ?? u.company?.verificationStatus ?? "",
        u.talent?.applicationsCount ?? "",
        u.company?.campaignsCount ?? "",
        u.company?.credits ?? "",
        u.company?.planLabel ?? "",
        u.statusReason ?? "",
        u.statusChangedAt ?? "",
        u.suspendedUntil ?? "",
        u.actionedBy ?? "",
        u.createdAt,
      ]);
      downloadCsv(
        `users-${tab.toLowerCase()}.csv`,
        toCsv([
          [
            "Name",
            "Email",
            "Type",
            "Status",
            "City",
            "Category",
            "Badges or verification",
            "Applications",
            "Campaigns",
            "Credits",
            "Plan",
            "Status reason",
            "Status changed",
            "Suspended until",
            "Actioned by",
            "Joined",
          ],
          ...rows,
        ]),
      );
      if (capped)
        setExportNote(
          `The export stopped at ${EXPORT_LIMIT.toLocaleString("en-IN")} rows. Narrow the filters to export the rest.`,
        );
    } catch {
      setExportNote("The export failed. Try again.");
    } finally {
      setExporting(false);
    }
  };

  const columns = useMemo<ColumnDef<AdminUserRow, unknown>[]>(() => {
    const member: ColumnDef<AdminUserRow, unknown> = {
      accessorKey: "name",
      header: "Member",
      cell: ({ row }) => (
        <div className="min-w-44">
          <p className="font-medium text-foreground">{row.original.name}</p>
          <p className="text-xs text-muted-foreground">
            {row.original.email ?? maskPhone(row.original.phone)}
          </p>
        </div>
      ),
    };
    const city: ColumnDef<AdminUserRow, unknown> = {
      id: "city",
      header: "City",
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {look.city(
            row.original.talent?.cityId ?? row.original.company?.cityId,
          )}
        </span>
      ),
    };
    const joined: ColumnDef<AdminUserRow, unknown> = {
      accessorKey: "createdAt",
      header: "Joined",
      cell: ({ getValue }) => (
        <span className="text-xs tabular-nums text-muted-foreground">
          {formatDate(getValue() as string)}
        </span>
      ),
    };
    const status: ColumnDef<AdminUserRow, unknown> = {
      accessorKey: "status",
      header: "Status",
      cell: ({ getValue }) => <StatusBadge status={getValue() as string} />,
    };
    if (tab === "TALENT")
      return [
        member,
        {
          id: "category",
          header: "Category",
          cell: ({ row }) =>
            row.original.talent?.categoryCodes.map(look.category).join(", ") ||
            "—",
        },
        city,
        {
          id: "badges",
          header: "Badges",
          cell: ({ row }) => (
            <div className="flex flex-wrap gap-1">
              {row.original.talent?.isMinor && <Pill tone="info">Minor</Pill>}
              {row.original.talent?.badges.map((badge) => (
                <Pill key={badge} tone="success">
                  {badge}
                </Pill>
              ))}
            </div>
          ),
        },
        {
          id: "applications",
          header: "Applications",
          cell: ({ row }) => (
            <span className="tabular-nums">
              {row.original.talent?.applicationsCount ?? 0}
            </span>
          ),
        },
        status,
        joined,
      ];
    if (tab === "COMPANY")
      return [
        member,
        {
          id: "category",
          header: "Category",
          cell: ({ row }) =>
            row.original.company?.categoryCode
              ? look.category(row.original.company.categoryCode)
              : "—",
        },
        city,
        {
          id: "verification",
          header: "Verification",
          cell: ({ row }) =>
            row.original.company ? (
              <StatusBadge status={row.original.company.verificationStatus} />
            ) : (
              "—"
            ),
        },
        {
          id: "campaigns",
          header: "Campaigns",
          cell: ({ row }) => (
            <span className="tabular-nums">
              {row.original.company?.campaignsCount ?? 0}
            </span>
          ),
        },
        {
          id: "credits",
          header: "Credits",
          cell: ({ row }) => (
            <span className="tabular-nums">
              {row.original.company?.credits ?? 0}
            </span>
          ),
        },
        {
          id: "plan",
          header: "Plan",
          cell: ({ row }) => row.original.company?.planLabel ?? "Pay as you go",
        },
        joined,
      ];
    return [
      member,
      {
        id: "type",
        header: "Type",
        cell: ({ row }) => humanize(row.original.accountType),
      },
      status,
      {
        id: "reason",
        header: "Reason",
        cell: ({ row }) => (
          <span className="line-clamp-2 max-w-60 text-xs text-muted-foreground">
            {row.original.statusReason ?? "—"}
          </span>
        ),
      },
      {
        id: "since",
        header: "Since",
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-muted-foreground">
            {row.original.statusChangedAt
              ? formatDateTime(row.original.statusChangedAt)
              : "—"}
          </span>
        ),
      },
      {
        id: "length",
        header: "Until",
        cell: ({ row }) =>
          row.original.suspendedUntil
            ? formatDate(row.original.suspendedUntil)
            : row.original.status === "BLOCKED"
              ? "Permanent"
              : "Until lifted",
      },
      {
        id: "actor",
        header: "Actioned by",
        cell: ({ row }) => row.original.actionedBy ?? "—",
      },
      {
        accessorKey: "lastSeenAt",
        header: "Last seen",
        cell: ({ getValue }) => (
          <span className="text-xs text-muted-foreground">
            {formatRelative(getValue() as string | null)}
          </span>
        ),
      },
    ];
  }, [tab, look]);

  const exportButton = (
    <Button
      size="sm"
      variant="outline"
      disabled={list.items.length === 0 || exporting}
      onClick={exportCsv}
    >
      <Download className="h-3.5 w-3.5" aria-hidden />
      {exporting ? "Exporting…" : "Export CSV"}
    </Button>
  );

  return (
    <div className="space-y-4">
      <PageHeaderActions>{exportButton}</PageHeaderActions>
      <PageTitle
        title="Users"
        description="Open complete talent and company profiles, or manage suspended accounts. Phone numbers are masked in lists; opening a member is audited."
        actions={
          <div className="flex justify-end lg:hidden">{exportButton}</div>
        }
      />
      {exportNote && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
        >
          {exportNote}
        </p>
      )}
      <TabBar
        label="Users"
        value={tab}
        onChange={(value) =>
          setParams({ type: value, status: "", verified: "" })
        }
        items={[
          {
            value: "TALENT",
            label: "Talent",
            icon: <UsersIcon className="h-4 w-4" aria-hidden />,
          },
          {
            value: "COMPANY",
            label: "Companies",
            icon: <Building2 className="h-4 w-4" aria-hidden />,
          },
          {
            value: "SUSPENDED",
            label: "Suspended accounts",
            icon: <Ban className="h-4 w-4" aria-hidden />,
          },
        ]}
      />
      <AdminToolbar
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setText("");
          setParams({ q: "", city: "", verified: "", status: "" });
        }}
      >
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Name, company, username, email or phone"
          aria-label="Search members"
          icon={<Search className="h-4 w-4" aria-hidden />}
          wrapperClassName="w-full sm:w-72"
        />
        <Combobox
          value={geo.stateCode}
          onValueChange={(value) => {
            geo.setStateCode(value);
            setParams({ city: "" });
          }}
          options={geo.states}
          placeholder="All states"
          searchPlaceholder="Search states"
          clearable
          aria-label="State"
          className="sm:w-48"
        />
        <Combobox<number>
          value={params.city ? Number(params.city) : ""}
          onValueChange={(value) => setParams({ city: String(value) })}
          options={geo.cities.map((c) => ({
            value: c.id,
            label: c.label,
          }))}
          placeholder="All cities"
          searchPlaceholder="Search cities"
          clearable
          aria-label="City"
          className="sm:w-48"
        />
        {tab !== "SUSPENDED" && (
          <OptionSelect
            value={params.verified}
            onValueChange={(value) => setParams({ verified: value })}
            options={[
              { value: "", label: "Any verification" },
              {
                value: "true",
                label: tab === "TALENT" ? "ID verified" : "Verified",
              },
              { value: "false", label: "Not verified" },
            ]}
            aria-label="Verification"
            className="sm:w-44"
          />
        )}
        {tab === "SUSPENDED" && (
          <OptionSelect
            value={params.status || "SUSPENDED"}
            onValueChange={(value) => setParams({ status: value })}
            options={[
              { value: "SUSPENDED", label: "Suspended" },
              { value: "BLOCKED", label: "Blocked" },
              { value: "PENDING_DELETION", label: "Deletion scheduled" },
              { value: "DELETED", label: "Deleted" },
            ]}
            aria-label="Status"
            className="sm:w-44"
          />
        )}
      </AdminToolbar>
      {recipient && (
        <MemberChatDrawer
          member={recipient}
          onClose={() => setRecipient(null)}
        />
      )}
      <DataTable
        caption="Members"
        columns={can("support.manage") ? [...columns, chat] : columns}
        data={paged.items}
        isLoading={list.isLoading}
        error={list.error}
        onRetry={() => list.refetch()}
        pagination={paged.pagination}
        getRowId={(row) => row.id}
        onRowClick={(row) => router.push(`/admin/users/${row.id}` as Route)}
        empty={{
          title: "No members found",
          description: "Try clearing or adjusting your search filters.",
          illustration: "people",
        }}
      />
    </div>
  );
}

export default function UsersPage() {
  return (
    <RequirePermission permission="users.read">
      <Suspense>
        <Users />
      </Suspense>
    </RequirePermission>
  );
}
