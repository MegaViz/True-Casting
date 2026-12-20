/** Wallet, credit ledger, billing catalog, orders, invoices, subscriptions. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, seg } from "@/lib/api/client";
import { useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type {
  BillingDetailsInput,
  Checkout,
  LedgerEntry,
  Order,
  OrderCreated,
  OrderKind,
  Page,
  PricingCatalog,
  Wallet,
} from "@/lib/api/types";
import { downloadCsv } from "@/lib/csv";

export function useWallet(enabled = true) {
  return useQuery({
    queryKey: keys.credits.wallet,
    queryFn: () => api.get<Wallet>("/credits/wallet"),
    enabled,
  });
}

export function useLedger() {
  return useCursorList<LedgerEntry>(keys.credits.ledger, (cursor) =>
    api.get<Page<LedgerEntry>>("/credits/ledger", {
      query: { cursor, limit: 50 },
    }),
  );
}

export function useBillingCatalog() {
  return useQuery({
    queryKey: keys.billing.catalog,
    queryFn: () => api.get<PricingCatalog>("/billing/catalog"),
    staleTime: 5 * 60_000,
  });
}

export function useOrders() {
  return useCursorList<Order>(keys.billing.orders, (cursor) =>
    api.get<Page<Order>>("/billing/orders", { query: { cursor, limit: 20 } }),
  );
}

export function useOrder(id: string | undefined, poll = false) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: keys.billing.order(id ?? ""),
    queryFn: async () => {
      const order = await api.get<Order>(`/billing/orders/${seg(id ?? "")}`);
      if (order.status === "PAID") {
        void queryClient.invalidateQueries({ queryKey: keys.credits.wallet });
        void queryClient.invalidateQueries({ queryKey: keys.credits.ledger });
        void queryClient.invalidateQueries({ queryKey: keys.billing.orders });
        void queryClient.invalidateQueries({
          queryKey: [...keys.billing.catalog, "current"],
        });
      }
      return order;
    },
    enabled: Boolean(id),
    refetchInterval: (query) =>
      poll && query.state.data?.status === "CREATED" ? 3000 : false,
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      kind: OrderKind;
      itemId: string;
      days?: number;
      billing?: BillingDetailsInput;
      idempotencyKey: string;
    }) => {
      const { idempotencyKey, ...body } = input;
      return api.post<OrderCreated>("/billing/orders", body, {
        idempotencyKey,
      });
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: keys.billing.orders }),
  });
}

export function useSubscribe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      planId: string;
      billing?: BillingDetailsInput;
      idempotencyKey: string;
    }) =>
      api.post<{
        subscriptionId: string;
        order: Order;
        checkout: Checkout | null;
      }>(
        "/billing/subscriptions",
        { planId: input.planId, billing: input.billing },
        { idempotencyKey: input.idempotencyKey },
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: keys.billing.orders }),
  });
}

export interface Entitlements {
  seats: number;
  exports: boolean;
  verifiedClientBadge: boolean;
  prioritySupport: boolean;
}

export interface CurrentSubscription {
  subscription: {
    id: string;
    status: "ACTIVE" | "PAST_DUE";
    plan: {
      id: string;
      code: string;
      label: string;
      interval: "MONTH" | "QUARTER" | "YEAR";
      pricePaise: number;
      creditsPerPeriod: number;
      featuredListingsPerPeriod: number;
      perks: Record<string, unknown>;
    };
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    featuredRemaining: number;
  } | null;
  entitlements: Entitlements;
}

/** Current plan ("Pay as you go" when null) and what it includes. */
export function useCurrentSubscription(enabled = true) {
  return useQuery({
    queryKey: [...keys.billing.catalog, "current"],
    queryFn: () =>
      api.get<CurrentSubscription>("/billing/subscriptions/current"),
    enabled,
    staleTime: 60_000,
  });
}

/** CSV export (plan perk): GET returns { fileName, csv }; 403 PLAN_REQUIRED without the perk. */
export function useCsvExport(path: string) {
  return useMutation({
    mutationFn: () => api.get<{ fileName: string; csv: string }>(path),
    onSuccess: ({ fileName, csv }) => downloadCsv(fileName, csv),
    meta: { successToast: "CSV exported" },
  });
}

export function useCancelSubscription() {
  return useMutation({
    mutationFn: () =>
      api.delete<{
        id: string;
        status: string;
        cancelAtPeriodEnd: boolean;
        currentPeriodEnd: string | null;
      }>("/billing/subscriptions/current"),
    meta: { successToast: "Subscription will end with the current period" },
  });
}

export async function invoiceDownloadUrl(invoiceId: string) {
  return api.get<{ invoiceNumber: string; url: string; expiresAt: string }>(
    `/billing/invoices/${seg(invoiceId)}/pdf`,
  );
}

/** Ledger rows → CSV (client-side export). */
export function ledgerToCsv(rows: LedgerEntry[]): string {
  const escape = (value: string | number | null) => {
    const text = value === null ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = ["Date", "Reason", "Change", "Balance after", "Note"];
  const lines = rows.map((row) =>
    [row.createdAt, row.reason, row.delta, row.balanceAfter, row.note]
      .map(escape)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n");
}
