"use client";

/** Orders with summary strip, status, and 5-minute signed GST invoice download. */
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { useMemo, useState } from "react";
import { WalletNav } from "@/app/(app)/(company)/company/wallet/components/wallet-nav";
import {
  PageHeaderActions,
  PageTitle,
  StatCard,
} from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import {
  CheckCircle2,
  Coins,
  Download,
  FileText,
  Receipt,
} from "@/components/ui/icons";
import { StatusBadge } from "@/components/ui/status-badge";
import { errorMessage } from "@/lib/api/errors";
import type { Order } from "@/lib/api/types";
import { formatDateTime, formatPaise, humanize } from "@/lib/format";
import { showErrorToast } from "@/lib/toast/toast-api";
import { invoiceDownloadUrl, useOrders } from "@/services/billing";

function InvoiceButton({ invoiceId }: { invoiceId: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const link = await invoiceDownloadUrl(invoiceId);
          window.open(link.url, "_blank", "noopener,noreferrer");
        } catch (error) {
          showErrorToast(errorMessage(error));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Download className="h-3.5 w-3.5" /> Invoice
    </Button>
  );
}

export default function OrdersPage() {
  const orders = useOrders();
  const stats = useMemo(() => {
    const items = orders.items;
    return {
      total: items.length,
      paid: items.filter((o) => o.status === "PAID").length,
      invoices: items.filter((o) => Boolean(o.invoice)).length,
    };
  }, [orders.items]);

  const columns = useMemo<ColumnDef<Order, unknown>[]>(
    () => [
      {
        accessorKey: "createdAt",
        header: "Date",
        cell: ({ getValue }) => (
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {formatDateTime(getValue() as string)}
          </span>
        ),
      },
      {
        accessorKey: "kind",
        header: "Item",
        cell: ({ row }) => (
          <span className="font-medium text-foreground">
            {row.original.billing?.description ?? humanize(row.original.kind)}
          </span>
        ),
      },
      {
        accessorKey: "totalPaise",
        header: "Total",
        cell: ({ row }) => (
          <div>
            <p className="font-medium tabular-nums">
              {formatPaise(row.original.totalPaise)}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              GST{" "}
              {formatPaise(
                row.original.cgstPaise +
                  row.original.sgstPaise +
                  row.original.igstPaise,
              )}
            </p>
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ getValue }) => <StatusBadge status={getValue() as string} />,
      },
      {
        id: "invoice",
        header: "GST invoice",
        cell: ({ row }) =>
          row.original.invoice ? (
            <div className="flex items-center gap-2">
              <span className="rounded bg-surface-raised px-2 py-0.5 font-mono text-xs text-foreground">
                {row.original.invoice.invoiceNumber}
              </span>
              <InvoiceButton invoiceId={row.original.invoice.id} />
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">—</span>
          ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-4">
      <PageHeaderActions>
        <Button size="sm" asChild>
          <Link href="/company/wallet/buy">
            <Coins className="h-3.5 w-3.5" aria-hidden />
            Buy credits
          </Link>
        </Button>
      </PageHeaderActions>
      <PageTitle
        title="Orders & invoices"
        description="View payment statuses and download signed GST tax invoices."
        actions={
          <Button size="sm" className="lg:hidden" asChild>
            <Link href="/company/wallet/buy">Buy credits</Link>
          </Button>
        }
      />
      <WalletNav />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Orders loaded"
          value={stats.total}
          loading={orders.isLoading}
          icon={<Receipt className="h-3.5 w-3.5" aria-hidden />}
        />
        <StatCard
          label="Paid orders"
          value={stats.paid}
          loading={orders.isLoading}
          tone={stats.paid > 0 ? "success" : undefined}
          icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden />}
        />
        <StatCard
          label="GST invoices ready"
          value={stats.invoices}
          loading={orders.isLoading}
          icon={<FileText className="h-3.5 w-3.5" aria-hidden />}
        />
      </div>

      <DataTable
        caption="Orders"
        columns={columns}
        data={orders.items}
        isLoading={orders.isLoading}
        error={orders.error}
        onRetry={() => orders.refetch()}
        hasMore={orders.hasNextPage}
        isLoadingMore={orders.isFetchingNextPage}
        onLoadMore={() => orders.fetchNextPage()}
        getRowId={(row) => row.id}
        empty={{ title: "No orders yet", illustration: "payments" }}
      />
    </div>
  );
}
