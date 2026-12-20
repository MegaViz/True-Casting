"use client";

/**
 * Promote a live listing with a fixed product: Featured (uses a plan slot when
 * one is free) or Top of search. Otherwise an order is created at the
 * GST-inclusive price and checkout opens. Disabled while purchases are off.
 */
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  BillingDetailsFields,
  openCheckout,
  toBillingInput,
  useBillingState,
} from "@/app/(app)/(company)/company/components/billing-details";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { errorMessage } from "@/lib/api/errors";
import { formatPaise } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useBillingCatalog, useCurrentSubscription } from "@/services/billing";
import { usePromoteListing } from "@/services/listings";

export function FeatureListingDialog({
  listingId,
  open,
  onOpenChange,
  initialCode,
}: {
  listingId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-selects the product chosen while drafting. */
  initialCode?: string | null;
}) {
  const catalog = useBillingCatalog();
  const current = useCurrentSubscription(open);
  const promote = usePromoteListing(listingId);
  const [billing, setBilling] = useBillingState();
  const products = catalog.data?.promotions ?? [];
  const [code, setCode] = useState(initialCode ?? "");
  const [error, setError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const enabled = catalog.data?.purchasesEnabled ?? false;
  const product = products.find((p) => p.code === code);
  const slots = current.data?.subscription?.featuredRemaining ?? 0;
  const viaSlot = product?.kind === "FEATURED" && slots > 0;

  useEffect(() => {
    if (!code && products[0]) setCode(initialCode ?? products[0].code);
  }, [code, products, initialCode]);

  const submit = async () => {
    if (!product) return;
    setError(null);
    let billingInput;
    if (!viaSlot) {
      const parsed = toBillingInput(billing);
      if ("error" in parsed) {
        setError(parsed.error);
        return;
      }
      billingInput = parsed.value;
    }
    try {
      const result = await promote.mutateAsync({
        productCode: product.code,
        billing: billingInput,
      });
      if (result.viaPlan) {
        onOpenChange(false);
        return;
      }
      setOrderId(result.order.id);
      setError(await openCheckout(result.checkout));
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setOrderId(null);
          setError(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Promote this listing</DialogTitle>
          <DialogDescription>
            Featured posts stand out in the talent feed. Top of search puts the
            post above every other.
          </DialogDescription>
        </DialogHeader>
        {orderId ? (
          <div className="space-y-2 px-2 text-sm">
            <p>
              Complete the payment in the checkout window. The promotion starts
              as soon as the payment succeeds.
            </p>
            <Link
              className="underline"
              href={"/company/wallet/orders" as Route}
            >
              View your orders
            </Link>
          </div>
        ) : (
          <div className="space-y-4 px-2">
            {!enabled && (
              <p
                role="status"
                className="rounded-md bg-muted px-3 py-2 text-sm"
              >
                Purchases are not available yet. A plan with featured slots can
                still be used.
              </p>
            )}
            <fieldset className="space-y-2">
              <legend className="sr-only">Promotion</legend>
              {products.map((p) => (
                <label
                  key={p.code}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm focus-within:ring-2 focus-within:ring-ring",
                    p.code === code
                      ? "border-brand bg-brand/5"
                      : "border-border",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="promotion"
                      value={p.code}
                      checked={p.code === code}
                      onChange={() => setCode(p.code)}
                      className="accent-[var(--brand)]"
                    />
                    <span className="font-medium">{p.label}</span>
                  </span>
                  <span className="text-right">
                    {p.kind === "FEATURED" && slots > 0 ? (
                      <span className="text-xs text-muted-foreground">
                        Plan slot ({slots} left)
                      </span>
                    ) : (
                      <>
                        {formatPaise(p.totalPaise)}
                        <span className="block text-xs text-muted-foreground">
                          incl. GST
                        </span>
                      </>
                    )}
                  </span>
                </label>
              ))}
            </fieldset>
            {product && !viaSlot && (
              <BillingDetailsFields value={billing} onChange={setBilling} />
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        )}
        <DialogFooter>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {orderId ? "Done" : "Cancel"}
            </Button>
            {!orderId && (
              <Button
                onClick={submit}
                loading={promote.isPending}
                disabled={!product || (!enabled && !viaSlot)}
              >
                {viaSlot
                  ? "Use plan slot"
                  : product
                    ? `Pay ${formatPaise(product.totalPaise)}`
                    : "Choose"}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
