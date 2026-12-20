"use client";

/**
 * Buy credit packs or subscribe to a plan: 2-column checkout workbench with
 * pricing cards (per-credit rates & perks) on left and sticky GST Invoice rail on right.
 */
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import {
  BillingDetailsFields,
  openCheckout,
  toBillingInput,
  useBillingState,
} from "@/app/(app)/(company)/company/components/billing-details";
import { WalletNav } from "@/app/(app)/(company)/company/wallet/components/wallet-nav";
import { PageTitle, Section } from "@/components/common/page-parts";
import { BuyCreditsSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { Check, Coins, Sparkles } from "@/components/ui/icons";
import { QueryState } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { errorMessage } from "@/lib/api/errors";
import { formatPaise, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  useBillingCatalog,
  useCreateOrder,
  useOrder,
  useSubscribe,
} from "@/services/billing";

export default function BuyPage() {
  const catalog = useBillingCatalog();
  const createOrder = useCreateOrder();
  const subscribe = useSubscribe();
  const [billing, setBilling] = useBillingState();
  const [error, setError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const order = useOrder(orderId ?? undefined, true);

  const buy = async (kind: "pack" | "plan", itemId: string) => {
    setError(null);
    const parsed = toBillingInput(billing);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    setBusyItem(itemId);
    const idempotencyKey = crypto.randomUUID();
    try {
      const result =
        kind === "pack"
          ? await createOrder.mutateAsync({
              kind: "CREDIT_PACK",
              itemId,
              billing: parsed.value,
              idempotencyKey,
            })
          : await subscribe.mutateAsync({
              planId: itemId,
              billing: parsed.value,
              idempotencyKey,
            });
      setOrderId(result.order.id);
      setError(await openCheckout(result.checkout));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyItem(null);
    }
  };

  return (
    <div className="space-y-4">
      <PageTitle
        title="Buy credits & plans"
        description="All prices include GST. A GST-compliant invoice is issued automatically for every purchase."
      />
      <WalletNav />
      <QueryState query={catalog} skeleton={<BuyCreditsSkeleton />}>
        {(data) => (
          <div className="space-y-4">
            {!data.purchasesEnabled && (
              <p
                role="status"
                className="rounded-xl border border-border bg-surface-raised/60 px-4 py-3 text-sm"
              >
                Online purchases are not available yet. Contact support to add
                credits to your account.
              </p>
            )}
            {orderId && (
              <div
                role="status"
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm"
              >
                <span className="font-medium">Order status:</span>
                <StatusBadge status={order.data?.status ?? "CREATED"} />
                <span className="text-muted-foreground">
                  {order.data?.status === "PAID"
                    ? "Payment received. Your credits are in the wallet."
                    : order.data?.status === "FAILED"
                      ? "The payment failed. You can try again."
                      : "Complete the payment in the checkout window."}
                </span>
                <Link
                  href={"/company/wallet/orders" as Route}
                  className="ml-auto inline-flex items-center font-medium text-brand underline-offset-2 hover:underline max-sm:min-h-11"
                >
                  View orders
                </Link>
              </div>
            )}

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_23rem]">
              <div className="min-w-0 space-y-4">
                <Section
                  title="Credit packs"
                  description="One-time top-ups. Credits never expire while your account is active."
                >
                  {data.creditPacks.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No credit packs are on sale right now.
                    </p>
                  ) : (
                    <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                      {data.creditPacks.map((pack) => {
                        const perCreditPaise = Math.round(
                          pack.totalPaise / Math.max(1, pack.credits),
                        );
                        return (
                          <li
                            key={pack.id}
                            className={cn(
                              "flex flex-col justify-between rounded-xl border p-4 transition-colors",
                              pack.isPopular
                                ? "border-brand/50 bg-brand/[0.03]"
                                : "border-border bg-surface-raised/30 hover:border-border-strong",
                            )}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-semibold text-foreground">
                                  {pack.label}
                                </p>
                                {pack.isPopular && (
                                  <Pill tone="brand">Popular</Pill>
                                )}
                              </div>
                              <p className="mt-2 flex items-baseline gap-1.5">
                                <span className="font-display text-2xl font-bold tabular-nums text-foreground">
                                  {pack.credits}
                                </span>
                                <span className="text-xs font-medium text-muted-foreground">
                                  credits
                                </span>
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                                ~{formatPaise(perCreditPaise)} / credit
                              </p>
                              <div className="mt-3 border-t border-border/60 pt-3">
                                <p className="font-display text-lg font-bold tabular-nums text-foreground">
                                  {formatPaise(pack.totalPaise)}
                                </p>
                                <p className="text-[11px] text-muted-foreground tabular-nums">
                                  {formatPaise(pack.pricePaise)} +{" "}
                                  {formatPaise(pack.gstPaise)} GST
                                </p>
                              </div>
                            </div>
                            <Button
                              className="mt-4 w-full"
                              variant={pack.isPopular ? "default" : "outline"}
                              disabled={!data.purchasesEnabled}
                              loading={busyItem === pack.id}
                              onClick={() => buy("pack", pack.id)}
                            >
                              <Coins className="h-3.5 w-3.5" aria-hidden />
                              Buy {pack.credits} credits
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Section>

                {data.plans.length > 0 && (
                  <Section
                    title="Subscription plans"
                    description="Recurring credits every billing period plus team seats, exports, and featured slots."
                  >
                    <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                      {data.plans.map((plan) => (
                        <li
                          key={plan.id}
                          className="flex flex-col justify-between rounded-xl border border-border bg-surface-raised/30 p-4 transition-colors hover:border-border-strong"
                        >
                          <div>
                            <p className="font-display text-base font-bold text-foreground">
                              {plan.label}
                            </p>
                            <div className="mt-2 flex items-baseline gap-1">
                              <span className="font-display text-2xl font-bold tabular-nums text-foreground">
                                {formatPaise(plan.totalPaise)}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                / {humanize(plan.interval).toLowerCase()}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground tabular-nums">
                              incl. {formatPaise(plan.gstPaise)} GST
                            </p>
                            <ul className="mt-3 space-y-1.5 border-t border-border/60 pt-3 text-xs text-foreground">
                              <li className="flex items-center gap-2">
                                <Check
                                  className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                  aria-hidden
                                />
                                <span>
                                  {plan.creditsPerPeriod} credits per{" "}
                                  {humanize(plan.interval).toLowerCase()}
                                </span>
                              </li>
                              {plan.featuredListingsPerPeriod > 0 && (
                                <li className="flex items-center gap-2">
                                  <Sparkles
                                    className="h-3.5 w-3.5 shrink-0 text-brand"
                                    aria-hidden
                                  />
                                  <span>
                                    {plan.featuredListingsPerPeriod} featured
                                    listing
                                    {plan.featuredListingsPerPeriod === 1
                                      ? ""
                                      : "s"}
                                  </span>
                                </li>
                              )}
                            </ul>
                          </div>
                          <Button
                            className="mt-4 w-full"
                            variant="outline"
                            disabled={!data.purchasesEnabled}
                            loading={busyItem === plan.id}
                            onClick={() => buy("plan", plan.id)}
                          >
                            Subscribe
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </Section>
                )}
              </div>

              <aside className="space-y-3 xl:sticky xl:top-14">
                <Section
                  title="GST invoice details"
                  description="Pre-filled from your company settings. Confirm before checking out."
                >
                  <BillingDetailsFields value={billing} onChange={setBilling} />
                </Section>
                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                  >
                    {error}
                  </p>
                )}
              </aside>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
