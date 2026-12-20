"use client";

/**
 * Payments (Admin): sales summary, transactions with search, dates, and
 * pagination, refunds, invoices, credits log, and manual credit adjustment.
 */
import type { ColumnDef } from "@tanstack/react-table";
import { Suspense, useEffect, useId, useMemo, useState } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import {
  AdminToolbar,
  DirtyActionBar,
} from "@/app/(app)/(admin)/admin/components/admin-ui";
import { addDays } from "@/app/(app)/(admin)/admin/utils/analytics";
import {
  Field,
  PageHeaderActions,
  PageTitle,
  Section,
  StatCard,
} from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable } from "@/components/ui/data-table";
import { DateRangePicker } from "@/components/ui/date-picker";
import {
  Coins,
  Download,
  Receipt,
  RotateCcw,
  Search,
  X,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import { useDebounce } from "@/hooks/use-debounce";
import { useUrlState } from "@/hooks/use-url-state";
import {
  compactQuery,
  useCursorPagination,
  usePaginationState,
} from "@/lib/api/hooks";
import type {
  AdminLedgerEntry,
  AdminOrder,
  LedgerReason,
  OrderStatus,
} from "@/lib/api/types";
import { downloadCsv, toCsv } from "@/lib/csv";
import { formatDateTime, formatPaise, humanize, todayIst } from "@/lib/format";
import {
  adminInvoicePdf,
  EXPORT_LIMIT,
  fetchAllPages,
  useAdjustCredits,
  useAdminLedger,
  useAdminOrders,
  useAdminUsers,
  useBillingSummary,
  useRefundOrder,
} from "@/services/admin";

const UUID = /^[0-9a-f-]{36}$/i;

const REASONS: LedgerReason[] = [
  "SIGNUP_GRANT",
  "PURCHASE",
  "PLAN_GRANT",
  "UNLOCK",
  "NO_REPLY_REFUND",
  "ADMIN_GRANT",
  "ADMIN_DEBIT",
  "EXPIRY",
  "CHARGEBACK",
];

function useSearchParam(value: string, set: (q: string) => void) {
  const [text, setText] = useState(value);
  const q = useDebounce(text, 400);
  useEffect(() => {
    if (q !== value) set(q);
  }, [q, value, set]);
  useEffect(() => {
    setText(value);
  }, [value]);
  return [text, setText] as const;
}

const searchable = (q: string) => (q.trim().length >= 2 ? q.trim() : undefined);

function subjectText(row: AdminLedgerEntry): string {
  const s = row.subject;
  if (!s) return "";
  return [
    s.talentName,
    s.listingTitle,
    s.description,
    s.amountPaise !== null ? formatPaise(s.amountPaise) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Pick a company by name for a credit adjustment. */
function CompanyPicker({
  companyId,
  onPick,
}: {
  companyId: string | undefined;
  onPick: (id: string, name: string) => void;
}) {
  const [text, setText] = useState("");
  const q = useDebounce(text, 300);
  const results = useAdminUsers({
    type: "COMPANY",
    q: searchable(q),
  });
  const matches = searchable(q)
    ? results.items.filter((u) => u.company).slice(0, 5)
    : [];
  return (
    <div className="space-y-2">
      <Input
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Search a company by name"
        aria-label="Company"
        icon={<Search className="h-4 w-4" aria-hidden />}
      />
      {matches.length > 0 && (
        <ul className="divide-y divide-border rounded-lg border border-border text-sm">
          {matches.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                aria-pressed={u.company?.id === companyId}
                className="w-full px-3 py-2 text-left hover:bg-hover/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:font-semibold"
                onClick={() => {
                  if (u.company) onPick(u.company.id, u.company.companyName);
                  setText("");
                }}
              >
                {u.company?.companyName}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Payments() {
  const id = useId();
  const [params, setParams] = useUrlState([
    "tab",
    "status",
    "companyId",
    "company",
    "q",
    "from",
    "to",
    "movement",
    "reason",
  ] as const);
  const tab = (params.tab === "credits" ? "credits" : "orders") as
    | "orders"
    | "credits";
  const companyId = UUID.test(params.companyId) ? params.companyId : undefined;
  const [text, setText] = useSearchParam(params.q, (q) => setParams({ q }));
  const to = params.to || todayIst();
  const from = params.from || addDays(to, -29);
  const range = { from: params.from || undefined, to: params.to || undefined };

  const orderFilters = {
    status: (params.status || undefined) as OrderStatus | undefined,
    companyId,
    q: companyId ? undefined : searchable(params.q),
    ...range,
  };
  const orderPaginationState = usePaginationState({ tab, ...orderFilters });
  const orders = useAdminOrders({
    ...orderFilters,
    limit: orderPaginationState.pageSize,
  });
  const pagedOrders = useCursorPagination(orders, orderPaginationState);

  const ledgerFilters = {
    companyId,
    q: companyId ? undefined : searchable(params.q),
    movement: (params.movement || undefined) as "IN" | "OUT" | undefined,
    reason: (params.reason || undefined) as LedgerReason | undefined,
    ...range,
  };
  const ledgerPaginationState = usePaginationState({ tab, ...ledgerFilters });
  const ledger = useAdminLedger({
    ...ledgerFilters,
    limit: ledgerPaginationState.pageSize,
  });
  const pagedLedger = useCursorPagination(ledger, ledgerPaginationState);

  const summary = useBillingSummary(from, to);
  const adjust = useAdjustCredits();
  const refund = useRefundOrder();
  const [refunding, setRefunding] = useState<AdminOrder | null>(null);
  const [delta, setDelta] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const hasActiveFilters = Boolean(
    companyId ||
      params.q.trim() ||
      params.from ||
      params.to ||
      (tab === "orders" ? params.status : params.movement || params.reason),
  );

  const openInvoice = async (invoiceId: string) => {
    try {
      const pdf = await adminInvoicePdf(invoiceId);
      window.open(pdf.url, "_blank", "noopener,noreferrer");
    } catch {
      setNote("The invoice is not ready yet. Try again in a minute.");
    }
  };

  const exportFinance = async () => {
    setExporting(true);
    setNote(null);
    try {
      const { items, capped } = await fetchAllPages<AdminOrder>(
        "/admin/orders",
        compactQuery(orderFilters) as Record<string, string>,
      );
      downloadCsv(
        `finance-report-${from}-to-${to}.csv`,
        toCsv([
          [
            "Date",
            "Company",
            "Item",
            "Kind",
            "Status",
            "Taxable (INR)",
            "CGST (INR)",
            "SGST (INR)",
            "IGST (INR)",
            "Total (INR)",
            "Invoice",
            "Provider",
            "Order id",
          ],
          ...items.map((o) => [
            o.createdAt,
            o.companyName,
            o.billing?.description ?? humanize(o.kind),
            o.kind,
            o.status,
            o.taxablePaise / 100,
            o.cgstPaise / 100,
            o.sgstPaise / 100,
            o.igstPaise / 100,
            o.totalPaise / 100,
            o.invoice?.invoiceNumber ?? "",
            o.provider,
            o.id,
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: openInvoice only sets local state.
  const orderColumns = useMemo<ColumnDef<AdminOrder, unknown>[]>(
    () => [
      {
        accessorKey: "createdAt",
        header: "Date",
        cell: ({ getValue }) => (
          <span className="text-xs tabular-nums text-muted-foreground">
            {formatDateTime(getValue() as string)}
          </span>
        ),
      },
      {
        accessorKey: "kind",
        header: "Item",
        cell: ({ row }) => (
          <span className="font-medium">
            {row.original.billing?.description ?? humanize(row.original.kind)}
          </span>
        ),
      },
      {
        id: "company",
        header: "Company",
        cell: ({ row }) => (
          <button
            type="button"
            className="text-left underline-offset-2 hover:underline"
            onClick={() =>
              setParams({
                companyId: row.original.companyId,
                company: row.original.companyName,
              })
            }
          >
            {row.original.billing?.name ?? row.original.companyName ?? "—"}
          </button>
        ),
      },
      {
        accessorKey: "totalPaise",
        header: "Total",
        cell: ({ getValue }) => (
          <span className="font-medium tabular-nums">
            {formatPaise(getValue() as number)}
          </span>
        ),
      },
      {
        id: "invoice",
        header: "Invoice",
        cell: ({ row }) =>
          row.original.invoice ? (
            <button
              type="button"
              className="font-mono text-xs underline"
              onClick={() =>
                row.original.invoice && openInvoice(row.original.invoice.id)
              }
            >
              {row.original.invoice.invoiceNumber}
            </button>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => <StatusBadge status={getValue() as string} />,
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) =>
          row.original.status === "PAID" ? (
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  setRefunding(row.original);
                }}
              >
                Refund
              </Button>
            </div>
          ) : null,
      },
    ],
    [setParams],
  );

  const ledgerColumns = useMemo<ColumnDef<AdminLedgerEntry, unknown>[]>(
    () => [
      {
        accessorKey: "createdAt",
        header: "Date",
        cell: ({ getValue }) => (
          <span className="text-xs tabular-nums text-muted-foreground">
            {formatDateTime(getValue() as string)}
          </span>
        ),
      },
      {
        id: "company",
        header: "Company",
        cell: ({ row }) => (
          <button
            type="button"
            className="text-left font-medium underline-offset-2 hover:underline"
            onClick={() =>
              setParams({
                companyId: row.original.companyId,
                company: row.original.companyName,
              })
            }
          >
            {row.original.companyName || "—"}
          </button>
        ),
      },
      {
        accessorKey: "reason",
        header: "Movement",
        cell: ({ row }) => (
          <div>
            <p className="font-medium">{humanize(row.original.reason)}</p>
            {(row.original.subject || row.original.note) && (
              <p className="text-xs text-muted-foreground">
                {subjectText(row.original) || row.original.note}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "delta",
        header: "Change",
        cell: ({ getValue }) => {
          const v = getValue() as number;
          return (
            <span
              className={
                v > 0
                  ? "font-semibold tabular-nums text-emerald-700 dark:text-emerald-400"
                  : "font-semibold tabular-nums text-foreground"
              }
            >
              {v > 0 ? `+${v}` : v}
            </span>
          );
        },
      },
      {
        accessorKey: "balanceAfter",
        header: "Balance",
        cell: ({ getValue }) => (
          <span className="tabular-nums text-muted-foreground">
            {getValue() as number}
          </span>
        ),
      },
    ],
    [setParams],
  );

  const deltaNumber = Number(delta);
  const deltaValid =
    Number.isInteger(deltaNumber) &&
    deltaNumber !== 0 &&
    Math.abs(deltaNumber) <= 10_000;
  const deltaError =
    delta.trim().length > 0 && !deltaValid
      ? "Enter a non-zero integer between -10,000 and 10,000."
      : undefined;

  const exportButton = (
    <Button
      size="sm"
      variant="outline"
      disabled={exporting}
      onClick={exportFinance}
    >
      <Download className="h-3.5 w-3.5" aria-hidden />
      {exporting ? "Exporting…" : "Export finance report"}
    </Button>
  );

  return (
    <div className="space-y-4">
      {tab === "orders" && (
        <PageHeaderActions>{exportButton}</PageHeaderActions>
      )}
      <PageTitle
        title="Payments"
        description="Sales, transactions and the credits log. Every change is audited."
        actions={
          tab === "orders" ? (
            <div className="flex justify-end lg:hidden">{exportButton}</div>
          ) : null
        }
      />
      {note && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
        >
          {note}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Credit packs"
          loading={summary.isLoading}
          value={formatPaise(summary.data?.packs.totalPaise ?? 0)}
          hint={`${summary.data?.packs.count ?? 0} sold`}
        />
        <StatCard
          label="Subscriptions"
          loading={summary.isLoading}
          value={formatPaise(summary.data?.subscriptions.totalPaise ?? 0)}
          hint={`${summary.data?.subscriptions.activePlans ?? 0} active plans`}
        />
        <StatCard
          label="Promotions"
          loading={summary.isLoading}
          value={formatPaise(summary.data?.promotions.totalPaise ?? 0)}
          hint={`${summary.data?.promotions.count ?? 0} featured or boosted`}
        />
      </div>

      <TabBar
        label="Payments section"
        value={tab}
        onChange={(value) => setParams({ tab: value })}
        items={[
          {
            value: "orders",
            label: "Transactions",
            icon: <Receipt className="h-4 w-4" aria-hidden />,
          },
          {
            value: "credits",
            label: "Credits log",
            icon: <Coins className="h-4 w-4" aria-hidden />,
          },
        ]}
      />

      <AdminToolbar
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setText("");
          setParams({
            companyId: "",
            company: "",
            q: "",
            from: "",
            to: "",
            status: "",
            movement: "",
            reason: "",
          });
        }}
      >
        {companyId ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setParams({ companyId: "", company: "" })}
          >
            {params.company || "Selected company"}
            <X className="h-3.5 w-3.5" aria-hidden />
          </Button>
        ) : (
          <Input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={
              tab === "orders" ? "Company or invoice number" : "Company name"
            }
            aria-label="Search"
            icon={<Search className="h-4 w-4" aria-hidden />}
            wrapperClassName="w-full sm:w-64"
          />
        )}
        <DateRangePicker
          from={params.from}
          to={params.to}
          max={todayIst()}
          onChange={(next) => setParams({ from: next.from, to: next.to })}
          placeholder="Last 30 days"
          aria-label="Date range"
        />
        {tab === "orders" ? (
          <OptionSelect
            value={params.status}
            onValueChange={(value) => setParams({ status: value })}
            options={[
              { value: "", label: "Any status" },
              { value: "CREATED", label: "Created" },
              { value: "PAID", label: "Paid" },
              { value: "FAILED", label: "Failed" },
              { value: "REFUNDED", label: "Refunded" },
            ]}
            aria-label="Order status"
            className="sm:w-40"
          />
        ) : (
          <>
            <OptionSelect
              value={params.movement}
              onValueChange={(value) => setParams({ movement: value })}
              options={[
                { value: "", label: "In and out" },
                { value: "IN", label: "Credits in" },
                { value: "OUT", label: "Credits out" },
              ]}
              aria-label="Movement"
              className="sm:w-36"
            />
            <OptionSelect
              value={params.reason}
              onValueChange={(value) => setParams({ reason: value })}
              options={[
                { value: "", label: "Any reason" },
                ...REASONS.map((r) => ({ value: r, label: humanize(r) })),
              ]}
              aria-label="Reason"
              className="sm:w-44"
            />
          </>
        )}
      </AdminToolbar>

      {tab === "orders" && (
        <DataTable
          caption="Orders"
          columns={orderColumns}
          data={pagedOrders.items}
          isLoading={orders.isLoading}
          error={orders.error}
          onRetry={() => orders.refetch()}
          pagination={pagedOrders.pagination}
          getRowId={(row) => row.id}
          empty={{
            title: "No orders",
            description: "No orders match the current filters.",
            illustration: "payments",
          }}
        />
      )}
      {tab === "credits" && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_22rem]">
          <div className="min-w-0">
            <DataTable
              caption="Credits log"
              columns={ledgerColumns}
              data={pagedLedger.items}
              isLoading={ledger.isLoading}
              error={ledger.error}
              onRetry={() => ledger.refetch()}
              pagination={pagedLedger.pagination}
              getRowId={(row) => row.id}
              empty={{
                title: "No credit movements",
                description: "No credit ledger entries match the filters.",
                illustration: "payments",
              }}
            />
          </div>
          <aside className="lg:sticky lg:top-14">
            <Section
              title="Adjust credits"
              description="Positive adds credits (grant), negative removes them (debit)."
            >
              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (deltaValid && companyId) setAdjusting(true);
                }}
              >
                <CompanyPicker
                  companyId={companyId}
                  onPick={(pickedId, name) =>
                    setParams({ companyId: pickedId, company: name })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  {companyId
                    ? `Selected: ${params.company || companyId}`
                    : "Choose a company first."}
                </p>
                <Field
                  id={`${id}-delta`}
                  label="Credits (±)"
                  error={deltaError}
                >
                  <Input
                    id={`${id}-delta`}
                    type="number"
                    min={-10000}
                    max={10000}
                    value={delta}
                    onChange={(e) => setDelta(e.target.value)}
                  />
                </Field>
                <DirtyActionBar
                  dirty={Boolean(delta.trim())}
                  submit
                  disabled={!deltaValid || !companyId}
                  saveLabel="Save changes"
                  hint="Ready to apply adjustment"
                  onCancel={() => setDelta("")}
                />
              </form>
            </Section>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={adjusting}
        onOpenChange={setAdjusting}
        title={`${deltaNumber > 0 ? "Grant" : "Remove"} ${Math.abs(deltaNumber)} credit${Math.abs(deltaNumber) === 1 ? "" : "s"}${params.company ? ` for ${params.company}` : ""}?`}
        description="The company sees this in its ledger."
        confirmLabel="Adjust credits"
        reason={{ label: "Reason (shown in the ledger)" }}
        loading={adjust.isPending}
        onConfirm={async (reason) => {
          if (!companyId) return;
          await adjust.mutateAsync({ companyId, delta: deltaNumber, reason });
          setAdjusting(false);
          setDelta("");
        }}
      />
      <ConfirmDialog
        open={refunding !== null}
        onOpenChange={(open) => !open && setRefunding(null)}
        title="Refund this order?"
        description={`${formatPaise(refunding?.totalPaise)} is refunded through ${refunding?.provider ?? "the provider"}; a credit note is issued.`}
        confirmLabel="Refund"
        confirmIcon={<RotateCcw className="h-4 w-4" aria-hidden />}
        destructive
        loading={refund.isPending}
        onConfirm={async () => {
          if (refunding) await refund.mutateAsync(refunding.id);
          setRefunding(null);
        }}
      />
    </div>
  );
}

export default function PaymentsPage() {
  return (
    <RequirePermission permission="payments.manage">
      <Suspense>
        <Payments />
      </Suspense>
    </RequirePermission>
  );
}
