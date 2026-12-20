"use client";

/** Sidebar card: current credit balance and direct path to plans & top-ups. */
import type { Route } from "next";
import Link from "next/link";
import { ArrowUpRight, Coins } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useWallet } from "@/services/billing";

export function CreditBalanceCard() {
  const wallet = useWallet();
  const balance = wallet.data?.balance;
  const low = balance !== undefined && balance === 0;

  return (
    <div
      className={cn(
        "rounded-lg border bg-card p-3 text-xs transition-colors",
        low ? "border-amber-300 dark:border-amber-800" : "border-border",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-muted-foreground">
          Credit balance
        </span>
        <span
          className={cn(
            "flex h-5 w-5 items-center justify-center rounded-md",
            low
              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
              : "bg-brand/10 text-brand",
          )}
        >
          <Coins className="h-3.5 w-3.5" aria-hidden />
        </span>
      </div>
      {wallet.isLoading ? (
        <Skeleton className="mt-1.5 h-6 w-14" />
      ) : (
        <p className="mt-1 font-display text-xl font-bold tracking-tight tabular-nums text-foreground">
          {balance ?? "—"}
        </p>
      )}
      <p className="mt-0.5 leading-snug text-muted-foreground">
        {low
          ? "Top up to unlock direct talent chats."
          : "1 credit per new chat · auto-refunded on no reply."}
      </p>
      <Link
        href={"/company/wallet/buy" as Route}
        className="mt-2.5 inline-flex w-full items-center justify-between rounded-md border border-border bg-surface-raised/60 px-2.5 py-1.5 font-medium text-foreground transition-colors hover:border-border-strong hover:bg-hover"
      >
        <span>{low ? "Buy credits" : "Credits & plans"}</span>
        <ArrowUpRight className="h-3.5 w-3.5 text-brand" aria-hidden />
      </Link>
    </div>
  );
}
