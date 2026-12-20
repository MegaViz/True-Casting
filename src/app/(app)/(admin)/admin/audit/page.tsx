"use client";

/**
 * Audit and events (Super Admin): every staff and security action with its
 * before/after values, sign-in & security trail, and platform events — all
 * with aligned filter toolbars and cursor pagination + rows-per-page selector.
 */
import type { ColumnDef } from "@tanstack/react-table";
import type { Route } from "next";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { changedKeys } from "@/app/(app)/(admin)/admin/audit/utils/audit";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { AdminToolbar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { PageTitle } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { DateRangePicker } from "@/components/ui/date-picker";
import { ChevronDown, ChevronRight, Download } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import { useUrlState } from "@/hooks/use-url-state";
import {
  compactQuery,
  useCursorPagination,
  usePaginationState,
} from "@/lib/api/hooks";
import type { AuditLogRow, AuthEventRow } from "@/lib/api/types";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatDateTime, humanize, todayIst } from "@/lib/format";
import { EXPORT_LIMIT, fetchAllPages, useTeam } from "@/services/admin";
import {
  type AuditFilters,
  type PlatformEvent,
  useAuditLogs,
  useAuthEvents,
  usePlatformEvents,
} from "@/services/platform";

const UUID = /^[0-9a-f-]{36}$/i;
const PARAMS = [
  "tab",
  "actorId",
  "action",
  "entityType",
  "entityId",
  "requestId",
  "from",
  "to",
  "type",
] as const;

/** An action, or a prefix ending in a dot that covers a family of actions. */
const ACTIONS = [
  { value: "", label: "Every action" },
  { value: "staff.", label: "Staff access and roles" },
  { value: "staff.sign_in", label: "Staff sign-ins" },
  { value: "staff.sign_in_failed", label: "Failed staff sign-ins" },
  { value: "session.", label: "Suspicious sessions" },
  { value: "auth.", label: "Password and two-factor changes" },
  { value: "mfa.", label: "Two-factor resets" },
  { value: "security_policy.", label: "Two-factor policy" },
  { value: "users.", label: "Member records opened" },
  { value: "documents.", label: "Identity documents opened" },
  { value: "reports.", label: "Report context opened" },
  { value: "member.", label: "Member moderation" },
  { value: "verification.", label: "Verification decisions" },
  { value: "listing.", label: "Post decisions" },
  { value: "report.", label: "Report decisions" },
  { value: "support.", label: "Support" },
  { value: "credits.", label: "Credit adjustments" },
  { value: "order.", label: "Refunds" },
  { value: "pricing.", label: "Pricing changes" },
  { value: "plan.", label: "Plan changes" },
  { value: "credit_pack.", label: "Credit pack changes" },
  { value: "app_config.", label: "App configuration" },
  { value: "catalog.", label: "Catalog changes" },
  { value: "banner.", label: "Banner changes" },
  { value: "offensive_term.", label: "Offensive term changes" },
  { value: "queue.", label: "Job retries" },
  { value: "error.", label: "Errors resolved" },
];

const EVENTS = [
  "company.verification_submitted",
  "kyc.submitted",
  "listing.submitted",
  "listing.published",
  "listing.closed",
  "application.created",
  "application.status_changed",
  "negotiation.requested",
  "invitation.sent",
  "invitation.answered",
  "chat.unlocked",
  "chat.refunded",
  "agreed_terms.confirmed",
  "order.paid",
  "order.failed",
  "order.refunded",
  "support.opened",
  "report.created",
  "account.deletion_requested",
  "account.export_requested",
  "company.team_joined",
];

function Diff({ row }: { row: AuditLogRow }) {
  const keys = changedKeys(row.before, row.after);
  const pick = (value: unknown, key: string) =>
    value && typeof value === "object"
      ? JSON.stringify((value as Record<string, unknown>)[key])
      : undefined;
  if (keys.length === 0)
    return (
      <p className="text-xs text-muted-foreground">No values were changed.</p>
    );
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="py-1 pr-2 font-medium">Field</th>
          <th className="py-1 pr-2 font-medium">Before</th>
          <th className="py-1 font-medium">After</th>
        </tr>
      </thead>
      <tbody className="font-mono">
        {keys.map((key) => (
          <tr key={key} className="border-t border-border align-top">
            <td className="py-1 pr-2">{key}</td>
            <td className="py-1 pr-2 break-all text-red-700 dark:text-red-300">
              {pick(row.before, key) ?? "—"}
            </td>
            <td className="py-1 break-all text-emerald-700 dark:text-emerald-300">
              {pick(row.after, key) ?? "—"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const ENTITY_LINKS: Record<string, (id: string) => string> = {
  member: (id) => `/admin/users/${id}`,
  listing: (id) => `/admin/listings/${id}`,
  report: (id) => `/admin/reports/${id}`,
  support_thread: (id) => `/admin/support/${id}`,
};

function Entity({ type, id }: { type: string; id: string }) {
  const href = ENTITY_LINKS[type]?.(id);
  const label = `${humanize(type)} ${UUID.test(id) ? id.slice(0, 8) : id}`;
  return href ? (
    <Link href={href as Route} className="underline underline-offset-2">
      {label}
    </Link>
  ) : (
    <span>{label}</span>
  );
}

function AuditLog({
  params,
  setParams,
}: {
  params: Record<(typeof PARAMS)[number], string>;
  setParams: (patch: Partial<Record<(typeof PARAMS)[number], string>>) => void;
}) {
  const team = useTeam();
  const baseFilters: AuditFilters = {
    actorId: UUID.test(params.actorId) ? params.actorId : undefined,
    action: params.action || undefined,
    entityType: params.entityType || undefined,
    entityId: params.entityId || undefined,
    requestId: params.requestId || undefined,
    from: params.from || undefined,
    to: params.to || undefined,
  };
  const paginationState = usePaginationState(baseFilters);
  const logs = useAuditLogs({
    ...baseFilters,
    limit: paginationState.pageSize,
  });
  const paged = useCursorPagination(logs, paginationState);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const hasActiveFilters = Boolean(
    params.actorId ||
      params.action ||
      params.from ||
      params.to ||
      params.entityId ||
      params.requestId,
  );

  const exportCsv = async () => {
    setExporting(true);
    setNote(null);
    try {
      const { items, capped } = await fetchAllPages<AuditLogRow>(
        "/admin/audit-logs",
        compactQuery({ ...baseFilters }) as Record<string, string>,
      );
      downloadCsv(
        `audit-log-${todayIst()}.csv`,
        toCsv([
          [
            "Time",
            "Actor",
            "Role",
            "Action",
            "Entity",
            "Entity id",
            "Reason",
            "IP",
            "Request id",
            "Before",
            "After",
          ],
          ...items.map((r) => [
            r.createdAt,
            r.actorName ?? "System",
            r.actorRole,
            r.action,
            r.entityType,
            r.entityId,
            r.reason,
            r.ip,
            r.requestId,
            r.before ? JSON.stringify(r.before) : "",
            r.after ? JSON.stringify(r.after) : "",
          ]),
        ]),
      );
      if (capped)
        setNote(
          `The export stopped at ${EXPORT_LIMIT.toLocaleString("en-IN")} rows. Narrow the dates to export the rest.`,
        );
    } catch {
      setNote("The export failed. Try again.");
    } finally {
      setExporting(false);
    }
  };

  const columns = useMemo<ColumnDef<AuditLogRow, unknown>[]>(
    () => [
      {
        id: "expand",
        header: "",
        cell: ({ row }) =>
          expandedId === row.original.id ? (
            <ChevronDown
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden
            />
          ) : (
            <ChevronRight
              className="h-3.5 w-3.5 text-muted-foreground"
              aria-hidden
            />
          ),
      },
      {
        accessorKey: "action",
        header: "Action",
        cell: ({ row }) => (
          <span className="font-medium text-foreground">
            {humanize(row.original.action)}
          </span>
        ),
      },
      {
        accessorKey: "entityType",
        header: "Entity",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
            <Pill className="shrink-0">
              {humanize(row.original.entityType)}
            </Pill>
            <span
              onClick={(e) => e.stopPropagation()}
              className="text-xs text-muted-foreground whitespace-nowrap"
            >
              <Entity
                type={row.original.entityType}
                id={row.original.entityId}
              />
            </span>
          </div>
        ),
      },
      {
        id: "actor",
        header: "Actor",
        cell: ({ row }) => (
          <span className="text-sm">
            {row.original.actorName ?? "System"}
            {row.original.actorRole && row.original.actorRole !== "SYSTEM"
              ? ` (${row.original.actorRole})`
              : ""}
          </span>
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Time",
        cell: ({ getValue }) => (
          <span className="text-xs tabular-nums text-muted-foreground whitespace-nowrap">
            {formatDateTime(getValue() as string)}
          </span>
        ),
      },
    ],
    [expandedId],
  );

  return (
    <div className="space-y-4">
      <AdminToolbar
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() =>
          setParams({
            actorId: "",
            action: "",
            from: "",
            to: "",
            entityId: "",
            requestId: "",
          })
        }
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={exporting || logs.items.length === 0}
            onClick={exportCsv}
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            {exporting ? "Exporting…" : "Export CSV"}
          </Button>
        }
      >
        <OptionSelect
          value={params.actorId}
          onValueChange={(value) => setParams({ actorId: value })}
          options={[
            { value: "", label: "Anyone" },
            ...(team.data?.items ?? []).map((m) => ({
              value: m.id,
              label: m.firstName || m.username,
            })),
          ]}
          aria-label="Staff member"
          className="sm:w-44"
        />
        <OptionSelect
          value={params.action}
          onValueChange={(value) => setParams({ action: value })}
          options={ACTIONS}
          aria-label="Action"
          className="sm:w-56"
        />
        <DateRangePicker
          from={params.from}
          to={params.to}
          max={todayIst()}
          onChange={(next) => setParams({ from: next.from, to: next.to })}
          placeholder="Any date"
          aria-label="Date range"
        />
        <Input
          value={params.entityId}
          onChange={(e) => setParams({ entityId: e.target.value.trim() })}
          placeholder="Record id"
          aria-label="Record id"
          wrapperClassName="w-full sm:w-40"
        />
        <Input
          value={params.requestId}
          onChange={(e) => setParams({ requestId: e.target.value.trim() })}
          placeholder="Request id"
          aria-label="Request id"
          wrapperClassName="w-full sm:w-40"
        />
      </AdminToolbar>

      {note && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
        >
          {note}
        </p>
      )}

      <DataTable
        caption="Staff and security audit log"
        columns={columns}
        data={paged.items}
        isLoading={logs.isLoading}
        error={logs.error}
        onRetry={() => logs.refetch()}
        pagination={paged.pagination}
        getRowId={(row) => row.id}
        expandedRowId={expandedId}
        onRowClick={(row) =>
          setExpandedId((curr) => (curr === row.id ? null : row.id))
        }
        renderExpandedRow={(row) => (
          <div className="space-y-2 overflow-x-auto rounded-lg border border-border/80 bg-card p-3">
            <p className="text-xs text-muted-foreground">
              <Entity type={row.entityType} id={row.entityId} /> · IP{" "}
              {row.ip ?? "—"} · request{" "}
              <span className="font-mono">{row.requestId ?? "—"}</span>
            </p>
            {row.userAgent && (
              <p className="text-xs break-all text-muted-foreground">
                {row.userAgent}
              </p>
            )}
            {row.reason && (
              <p className="text-xs font-medium">Reason: {row.reason}</p>
            )}
            <Diff row={row} />
          </div>
        )}
        empty={{ title: "No entries match", illustration: "records" }}
      />
    </div>
  );
}

const AUTH_EVENT_TYPES = [
  "sign_in.success",
  "sign_in.failed",
  "sign_in.locked",
  "sign_out",
  "sign_out.all",
  "session.token_reuse",
  "mfa.challenge",
  "mfa.success",
  "mfa.failed",
  "mfa.locked",
  "mfa.email_sent",
  "mfa.recovery_used",
  "mfa.enabled",
  "mfa.switched",
  "mfa.disabled",
  "mfa.codes_regenerated",
  "mfa.admin_reset",
  "password.reset_requested",
  "password.reset",
  "password.reset_failed",
  "password.changed",
  "email.change_requested",
  "email.changed",
  "reauth.success",
  "reauth.failed",
  "policy.changed",
  "account.created",
];

const BAD_EVENTS = /failed|locked|reuse|admin_reset/;

/** Sign-in and security events: who tried to get in, from where, and what changed on the account. */
function SignIns({
  params,
  setParams,
}: {
  params: Record<(typeof PARAMS)[number], string>;
  setParams: (patch: Partial<Record<(typeof PARAMS)[number], string>>) => void;
}) {
  const baseFilters = {
    type: params.type || undefined,
    memberId: UUID.test(params.entityId) ? params.entityId : undefined,
    ip: params.requestId || undefined,
    from: params.from || undefined,
    to: params.to || undefined,
  };
  const paginationState = usePaginationState(baseFilters);
  const events = useAuthEvents({
    ...baseFilters,
    limit: paginationState.pageSize,
  });
  const paged = useCursorPagination(events, paginationState);
  const [note, setNote] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const hasActiveFilters = Boolean(
    params.type ||
      params.from ||
      params.to ||
      params.entityId ||
      params.requestId,
  );

  const exportCsv = async () => {
    setExporting(true);
    setNote(null);
    try {
      const { items, capped } = await fetchAllPages<AuthEventRow>(
        "/admin/auth-events",
        compactQuery({ ...baseFilters }) as Record<string, string>,
      );
      downloadCsv(
        `sign-in-events-${todayIst()}.csv`,
        toCsv([
          [
            "Time",
            "Event",
            "Member",
            "Role",
            "Client",
            "IP",
            "Request id",
            "Detail",
          ],
          ...items.map((r) => [
            r.createdAt,
            r.type,
            r.memberId,
            r.role,
            r.clientKind,
            r.ip,
            r.requestId,
            r.detail ? JSON.stringify(r.detail) : "",
          ]),
        ]),
      );
      if (capped)
        setNote(
          `The export stopped at ${EXPORT_LIMIT.toLocaleString("en-IN")} rows. Narrow the dates to export the rest.`,
        );
    } catch {
      setNote("The export failed. Try again.");
    } finally {
      setExporting(false);
    }
  };

  const columns = useMemo<ColumnDef<AuthEventRow, unknown>[]>(
    () => [
      {
        accessorKey: "type",
        header: "Event",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium">{humanize(row.original.type)}</span>
            {BAD_EVENTS.test(row.original.type) && (
              <Pill tone="warning">Check</Pill>
            )}
          </div>
        ),
      },
      {
        accessorKey: "role",
        header: "Role",
        cell: ({ getValue }) =>
          getValue() ? (
            <Pill>{getValue() as string}</Pill>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        accessorKey: "memberId",
        header: "Member",
        cell: ({ getValue }) => {
          const id = getValue() as string | null;
          return id ? (
            <Link
              href={`/admin/users/${id}` as Route}
              className="font-mono text-xs underline underline-offset-2"
            >
              {id.slice(0, 8)}
            </Link>
          ) : (
            <span className="text-muted-foreground">—</span>
          );
        },
      },
      {
        id: "client",
        header: "IP & Client",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.ip ?? "—"}
            {row.original.clientKind ? ` · ${row.original.clientKind}` : ""}
          </span>
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Time",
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
    <div className="space-y-4">
      <AdminToolbar
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() =>
          setParams({
            type: "",
            from: "",
            to: "",
            entityId: "",
            requestId: "",
          })
        }
        actions={
          <Button
            size="sm"
            variant="outline"
            disabled={exporting || events.items.length === 0}
            onClick={exportCsv}
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            {exporting ? "Exporting…" : "Export CSV"}
          </Button>
        }
      >
        <OptionSelect
          value={params.type}
          onValueChange={(value) => setParams({ type: value })}
          options={[
            { value: "", label: "Every event" },
            ...AUTH_EVENT_TYPES.map((t) => ({ value: t, label: humanize(t) })),
          ]}
          aria-label="Event"
          className="sm:w-56"
        />
        <DateRangePicker
          from={params.from}
          to={params.to}
          max={todayIst()}
          onChange={(next) => setParams({ from: next.from, to: next.to })}
          placeholder="Any date"
          aria-label="Date range"
        />
        <Input
          value={params.entityId}
          onChange={(e) => setParams({ entityId: e.target.value.trim() })}
          placeholder="Member id"
          aria-label="Member id"
          wrapperClassName="w-full sm:w-56"
        />
        <Input
          value={params.requestId}
          onChange={(e) => setParams({ requestId: e.target.value.trim() })}
          placeholder="IP address"
          aria-label="IP address"
          wrapperClassName="w-full sm:w-40"
        />
      </AdminToolbar>
      {note && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
        >
          {note}
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Kept for 180 days. Codes, passwords and email addresses are never stored
        here.
      </p>
      <DataTable
        caption="Sign-in and security events"
        columns={columns}
        data={paged.items}
        isLoading={events.isLoading}
        error={events.error}
        onRetry={() => events.refetch()}
        pagination={paged.pagination}
        getRowId={(row) => row.id}
        empty={{ title: "No events match", illustration: "records" }}
      />
    </div>
  );
}

function Events({
  type,
  setType,
}: {
  type: string;
  setType: (type: string) => void;
}) {
  const paginationState = usePaginationState({ type });
  const events = usePlatformEvents({
    type: type || undefined,
    limit: paginationState.pageSize,
  });
  const paged = useCursorPagination(events, paginationState);

  const columns = useMemo<ColumnDef<PlatformEvent, unknown>[]>(
    () => [
      {
        accessorKey: "eventType",
        header: "Event",
        cell: ({ getValue }) => (
          <span className="font-medium">{humanize(getValue() as string)}</span>
        ),
      },
      {
        id: "entity",
        header: "Aggregate",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            <Entity
              type={row.original.aggregateType}
              id={row.original.aggregateId}
            />
          </span>
        ),
      },
      {
        id: "delivery",
        header: "Outbox",
        cell: ({ row }) =>
          !row.original.publishedAt ? (
            <Pill tone="warning">Not sent yet</Pill>
          ) : (
            <Pill tone="success">Published</Pill>
          ),
      },
      {
        accessorKey: "createdAt",
        header: "Created",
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
    <div className="space-y-4">
      <AdminToolbar
        hasActiveFilters={Boolean(type)}
        onResetFilters={() => setType("")}
      >
        <OptionSelect
          value={type}
          onValueChange={setType}
          options={[
            { value: "", label: "Every event" },
            ...EVENTS.map((e) => ({ value: e, label: humanize(e) })),
          ]}
          aria-label="Event"
          className="sm:w-64"
        />
      </AdminToolbar>
      <DataTable
        caption="Platform events"
        columns={columns}
        data={paged.items}
        isLoading={events.isLoading}
        error={events.error}
        onRetry={() => events.refetch()}
        pagination={paged.pagination}
        getRowId={(row) => row.id}
        empty={{
          title: "No events in the last 7 days",
          illustration: "records",
        }}
      />
    </div>
  );
}

function Audit() {
  const [params, setParams] = useUrlState(PARAMS);
  const tab =
    params.tab === "events"
      ? "events"
      : params.tab === "signins"
        ? "signins"
        : "audit";
  return (
    <div className="space-y-4">
      <PageTitle
        title="Audit & events"
        description="Who did what, and what the platform did on its own. The audit log cannot be edited or deleted."
      />
      <TabBar
        label="Log"
        value={tab}
        onChange={(value) => setParams({ tab: value })}
        items={[
          { value: "audit", label: "Staff and security" },
          { value: "signins", label: "Sign-in and security" },
          { value: "events", label: "Platform events" },
        ]}
      />
      {tab === "audit" ? (
        <AuditLog params={params} setParams={setParams} />
      ) : tab === "signins" ? (
        <SignIns params={params} setParams={setParams} />
      ) : (
        <Events type={params.type} setType={(type) => setParams({ type })} />
      )}
    </div>
  );
}

export default function AuditPage() {
  return (
    <RequirePermission permission="audit.read">
      <Suspense>
        <Audit />
      </Suspense>
    </RequirePermission>
  );
}
