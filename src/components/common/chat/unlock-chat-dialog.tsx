"use client";

/**
 * Unlock (or reopen) a chat with a talent for a listing. Shows the cost and
 * balance first; the request is idempotent per dialog opening, and an
 * existing conversation opens free of charge.
 */
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { errorMessage, hasCode } from "@/lib/api/errors";
import { unlockPricingLine } from "@/lib/unlock-pricing";
import { useBillingCatalog } from "@/services/billing";
import { useUnlockChat, useUnlockQuote } from "@/services/chat";

export function UnlockChatDialog({
  open,
  onOpenChange,
  listingId,
  talentId,
  talentName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listingId: string;
  talentId: string;
  talentName: string;
}) {
  const router = useRouter();
  const quote = useUnlockQuote(listingId, talentId, open);
  const catalog = useBillingCatalog();
  const unlock = useUnlockChat();
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<{
    message: string;
    credits: boolean;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setKey(crypto.randomUUID());
      setError(null);
    }
  }, [open]);

  const cost = quote.data?.cost;
  const refundHours = catalog.data?.refundWindowHours ?? 72;
  const balance = quote.data?.balance;
  const existing = Boolean(quote.data?.threadId);
  const costText =
    cost === undefined ? "…" : `${cost} credit${cost === 1 ? "" : "s"}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Message {talentName}</DialogTitle>
          <DialogDescription>
            {existing
              ? "You already have a conversation with this talent about this post. It opens for free."
              : `Opening this conversation costs ${costText}${quote.data?.kind === "DIRECT" ? " (direct outreach)" : ""}. If ${talentName} does not reply within ${refundHours} hours, the credits are refunded automatically.`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 px-2 text-sm">
          <p className="text-xs text-muted-foreground">
            {unlockPricingLine(catalog.data)}
          </p>
          <p>
            Your balance:{" "}
            <span className="font-semibold">
              {balance === undefined
                ? "…"
                : `${balance} credit${balance === 1 ? "" : "s"}`}
            </span>
          </p>
          {error && (
            <p role="alert" className="text-destructive">
              {error.message}{" "}
              {error.credits && (
                <Link
                  href={"/company/wallet/buy" as Route}
                  className="underline"
                >
                  Buy credits
                </Link>
              )}
            </p>
          )}
        </div>
        <DialogFooter>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              loading={unlock.isPending}
              disabled={quote.isLoading || cost === undefined}
              onClick={async () => {
                setError(null);
                try {
                  const result = await unlock.mutateAsync({
                    listingId,
                    talentId,
                    idempotencyKey: key,
                    expectedCost: existing ? undefined : cost,
                  });
                  onOpenChange(false);
                  router.push(`/company/chat/${result.thread.id}` as Route);
                } catch (e) {
                  if (hasCode(e, "UNLOCK_PRICE_CHANGED")) {
                    // Nothing was charged: show the new price and a fresh key.
                    await quote.refetch();
                    setKey(crypto.randomUUID());
                  }
                  setError({
                    message: hasCode(e, "UNLOCK_PRICE_CHANGED")
                      ? "The price changed. Check the new price and try again."
                      : errorMessage(e),
                    credits: hasCode(e, "INSUFFICIENT_CREDITS"),
                  });
                }
              }}
            >
              Open conversation
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
