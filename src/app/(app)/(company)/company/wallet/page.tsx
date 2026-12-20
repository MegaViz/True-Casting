"use client";

/** Wallet: 3-col KPI strip + 2-column credit ledger & plan entitlements rail. */
import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { useMemo, useState } from "react";
import { WalletNav } from "@/app/(app)/(company)/company/wallet/components/wallet-nav";
import {
  PageHeaderActions,
  PageTitle,
  Section,
  StatCard,
} from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable } from "@/components/ui/data-table";
import {
  CheckCircle2,
  Coins,
  CreditCard,
  Download,
  Receipt,
  ShieldCheck,
} from "@/components/ui/icons";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { hasCode } from "@/lib/api/errors";
import type { LedgerEntry, LedgerReason } from "@/lib/api/types";
import { downloadCsv } from "@/lib/csv";
import { formatDate, formatDateTime, formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  ledgerToCsv,
  useBillingCatalog,
  useCancelSubscription,
  useCurrentSubscription,
  useLedger,
  useWallet,
} from "@/services/billing";

const REASONS: Record<LedgerReason, string> = {
  SIGNUP_GRANT: "Sign-up credits",
  PURCHASE: "Purchase",
  PLAN_GRANT: "Plan credits",
  UNLOCK: "Chat unlock",
  NO_REPLY_REFUND: "Refund (no reply)",
  ADMIN_GRANT: "Added by support",
  ADMIN_DEBIT: "Removed by support",
  EXPIRY: "Expired",
  CHARGEBACK: "Chargeback",
};

export default function WalletPage() {
  const wallet = useWallet();
  const ledger = useLedger();
  const catalog = useBillingCatalog();
  const cancel = useCancelSubscription();
  const current = useCurrentSubscription();
  const [reason, setReason] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [noSubscription, setNoSubscription] = useState(false);

  const rows = useMemo(
    () =>
      reason
        ? ledger.items.filter((row) => row.reason === reason)
        : ledger.items,
    [ledger.items, reason],
  );

  const columns = useMemo<ColumnDef<LedgerEntry, unknown>[]>(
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
        accessorKey: "reason",
        header: "Activity",
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-foreground">
              {REASONS[row.original.reason] ?? row.original.reason}
            </p>
            {(row.original.subject || row.original.note) && (
              <p className="text-xs text-muted-foreground">
                {[
                  row.original.subject?.talentName,
                  row.original.subject?.listingTitle,
                  row.original.subject?.description,
                  row.original.subject?.amountPaise != null
                    ? formatPaise(row.original.subject.amountPaise)
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || row.original.note}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: "delta",
        header: "Change",
        cell: ({ getValue }) => {
          const delta = getValue() as number;
          return (
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                delta >= 0
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "bg-muted text-foreground",
              )}
            >
              {delta > 0 ? `+${delta}` : delta}
            </span>
          );
        },
      },
      {
        accessorKey: "balanceAfter",
        header: "Balance",
        cell: ({ getValue }) => (
          <span className="font-medium tabular-nums">
            {getValue() as number}
          </span>
        ),
      },
    ],
    [],
  );

  const exportCsv = () => {
    downloadCsv(
      `credit-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      ledgerToCsv(rows),
    );
  };

  const entitlements = current.data?.entitlements;
  const sub = current.data?.subscription;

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
        title="Wallet & plans"
        description="Credits unlock chats with talent: one credit per new conversation, refunded automatically if they do not reply in time."
        actions={
          <Button size="sm" className="lg:hidden" asChild>
            <Link href="/company/wallet/buy">Buy credits</Link>
          </Button>
        }
      />
      <WalletNav />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_1fr]">
        <div className="rounded-2xl bg-[#111114] p-6 text-white">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">
                Credit balance
              </p>
              <p className="font-display text-4xl font-bold tabular-nums text-white">
                {wallet.isLoading ? "—" : (wallet.data?.balance ?? 0)}
              </p>
              <p className="text-xs text-white/75">
                Credits cover profile unlocks and outreach on verified talent.
              </p>
            </div>
            <Button
              size="sm"
              asChild
              className="bg-brand text-white hover:bg-brand-dark"
            >
              <Link href="/company/wallet/buy">
                <Coins className="h-3.5 w-3.5" aria-hidden />
                Top up credits
              </Link>
            </Button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-xs">
            <div>
              <p className="text-white/60">Purchased (lifetime)</p>
              <p className="mt-0.5 font-semibold text-white tabular-nums">
                {wallet.data?.lifetimePurchased ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-white/60">Used (lifetime)</p>
              <p className="mt-0.5 font-semibold text-white tabular-nums">
                {wallet.data?.lifetimeSpent ?? "—"}
              </p>
            </div>
          </div>
        </div>

        <StatCard
          label="Current plan"
          value={sub?.plan.label ?? "Pay as you go"}
          loading={current.isLoading}
          hint={
            sub
              ? `Renews ${formatDate(sub.currentPeriodEnd)}`
              : "No monthly commitment — upgrade any time for lower credit rates"
          }
          icon={<CreditCard className="h-3.5 w-3.5" />}
        />
      </div>

      {catalog.data && catalog.data.creditPacks.length > 0 && (
        <Section
          title="Credit packs"
          description="One-off packs with automatic GST invoices. Credits never expire while your workspace is active."
          actions={
            <Link
              href="/company/wallet/buy"
              className="inline-flex min-h-11 items-center text-xs font-semibold text-brand hover:underline sm:min-h-0"
            >
              Checkout →
            </Link>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {catalog.data.creditPacks.map((pack) => {
              const perCredit = Math.round(pack.pricePaise / pack.credits);
              return (
                <div
                  key={pack.id}
                  className={cn(
                    "flex flex-col justify-between gap-3 rounded-xl border bg-card p-4",
                    pack.isPopular
                      ? "border-brand/60 ring-1 ring-brand/20"
                      : "border-border",
                  )}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-foreground">
                        {pack.label}
                      </span>
                      {pack.isPopular && <Pill tone="brand">POPULAR</Pill>}
                    </div>
                    <p className="font-display text-2xl font-bold text-foreground tabular-nums">
                      {formatPaise(pack.pricePaise)}
                    </p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {pack.credits} credits · {formatPaise(perCredit)} / credit
                    </p>
                  </div>
                  <Button
                    variant={pack.isPopular ? "default" : "outline"}
                    size="sm"
                    asChild
                  >
                    <Link href="/company/wallet/buy">Buy pack</Link>
                  </Button>
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {catalog.data && catalog.data.plans.length > 0 && (
        <Section
          title="Monthly plans"
          description="Recurring monthly credits plus featured campaign slots."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {catalog.data.plans.map((plan) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-semibold text-foreground">
                      {plan.label}
                    </span>
                    <Pill tone="neutral">{plan.interval.toLowerCase()}</Pill>
                  </div>
                  <p className="font-display text-2xl font-bold text-foreground tabular-nums">
                    {formatPaise(plan.pricePaise)}
                    <span className="text-xs font-normal text-muted-foreground">
                      {" "}
                      / {plan.interval.toLowerCase()}
                    </span>
                  </p>
                  <ul className="space-y-1 pt-1 text-xs text-muted-foreground">
                    <li>{plan.creditsPerPeriod} credits per cycle</li>
                    <li>
                      {plan.featuredListingsPerPeriod} featured campaign slot
                      {plan.featuredListingsPerPeriod === 1 ? "" : "s"}
                    </li>
                  </ul>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/company/wallet/buy">Choose {plan.label}</Link>
                </Button>
              </div>
            ))}
          </div>
        </Section>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_21rem]">
        <Section
          title="Credit history"
          description="Every credit added, spent, or refunded."
          actions={
            <>
              <OptionSelect
                value={reason}
                onValueChange={setReason}
                options={[
                  { value: "", label: "All reasons" },
                  ...Object.entries(REASONS).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
                aria-label="Filter by reason"
                className="w-full min-h-12 sm:w-52 sm:min-h-0"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={rows.length === 0}
                onClick={exportCsv}
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
            </>
          }
        >
          <DataTable
            mobileCards
            caption="Credit ledger"
            columns={columns}
            data={rows}
            isLoading={ledger.isLoading}
            error={ledger.error}
            onRetry={() => ledger.refetch()}
            hasMore={ledger.hasNextPage}
            isLoadingMore={ledger.isFetchingNextPage}
            onLoadMore={() => ledger.fetchNextPage()}
            getRowId={(row) => row.id}
            empty={{
              title: "No credit movements yet",
              illustration: "payments",
            }}
          />
        </Section>

        <aside className="space-y-4 lg:sticky lg:top-14">
          <Section
            title="Current plan"
            actions={
              sub ? (
                <Pill tone={sub.status === "PAST_DUE" ? "danger" : "success"}>
                  {sub.status === "PAST_DUE" ? "Past due" : "Active"}
                </Pill>
              ) : (
                <Pill>Pay as you go</Pill>
              )
            }
          >
            {current.data && (
              <div className="space-y-3 text-sm">
                <div>
                  <p className="font-display text-lg font-bold text-foreground">
                    {sub?.plan.label ?? "Pay as you go"}
                  </p>
                  {sub ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {sub.cancelAtPeriodEnd ? "Ends" : "Renews"}{" "}
                      {formatDate(sub.currentPeriodEnd)} ·{" "}
                      {sub.featuredRemaining} featured slot
                      {sub.featuredRemaining === 1 ? "" : "s"} left
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Buy credit packs on demand or upgrade for team seats &
                      exports.
                    </p>
                  )}
                </div>

                {entitlements && (
                  <ul className="space-y-1.5 border-t border-border/70 pt-3 text-xs">
                    <li className="flex items-center gap-2 text-foreground">
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                        aria-hidden
                      />
                      <span>
                        {entitlements.seats} team seat
                        {entitlements.seats === 1 ? "" : "s"}
                      </span>
                    </li>
                    <li
                      className={cn(
                        "flex items-center gap-2",
                        entitlements.exports
                          ? "text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          entitlements.exports
                            ? "text-emerald-600"
                            : "opacity-35",
                        )}
                        aria-hidden
                      />
                      <span>CSV shortlist & applicant exports</span>
                    </li>
                    <li
                      className={cn(
                        "flex items-center gap-2",
                        entitlements.verifiedClientBadge
                          ? "text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          entitlements.verifiedClientBadge
                            ? "text-emerald-600"
                            : "opacity-35",
                        )}
                        aria-hidden
                      />
                      <span>Verified Client badge</span>
                    </li>
                    <li
                      className={cn(
                        "flex items-center gap-2",
                        entitlements.prioritySupport
                          ? "text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      <CheckCircle2
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          entitlements.prioritySupport
                            ? "text-emerald-600"
                            : "opacity-35",
                        )}
                        aria-hidden
                      />
                      <span>Priority support queue</span>
                    </li>
                  </ul>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <Button size="sm" className="w-full" asChild>
                    <Link href="/company/wallet/buy">
                      {sub ? "Manage or top up" : "Explore credits & plans"}
                    </Link>
                  </Button>
                  {!noSubscription && sub && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setConfirmCancel(true)}
                    >
                      Cancel subscription
                    </Button>
                  )}
                </div>
              </div>
            )}
          </Section>

          <Section title="Refunds & GST invoices">
            <ul className="space-y-2.5 text-xs text-muted-foreground">
              <li className="flex items-start gap-2">
                <ShieldCheck
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand"
                  aria-hidden
                />
                <span>
                  Unlocked chats carry an automatic refund window if talent does
                  not reply in time.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Receipt
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand"
                  aria-hidden
                />
                <span>
                  Download GST invoices for every order from{" "}
                  <Link
                    href="/company/wallet/orders"
                    className="inline-flex min-h-12 items-center font-medium text-foreground underline underline-offset-2"
                  >
                    Orders & invoices
                  </Link>
                  .
                </span>
              </li>
            </ul>
          </Section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Cancel your subscription?"
        description="It stays active until the end of the current period; no further renewals are charged."
        confirmLabel="Cancel subscription"
        destructive
        loading={cancel.isPending}
        onConfirm={async () => {
          try {
            await cancel.mutateAsync();
          } catch (error) {
            if (hasCode(error, "NO_ACTIVE_SUBSCRIPTION"))
              setNoSubscription(true);
          }
          setConfirmCancel(false);
        }}
      />
    </div>
  );
}
