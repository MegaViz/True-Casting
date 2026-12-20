"use client";

/** Time left of the 24-hour review target; updates every minute. */
import { useEffect, useState } from "react";
import { reviewTimeLeft } from "@/app/(app)/(admin)/admin/verifications/utils/review-timer";
import { AlertTriangle, Clock } from "@/components/ui/icons";
import { Pill } from "@/components/ui/status-badge";
import { cn } from "@/lib/utils";

export function useReviewTimeLeft(submittedAt: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return reviewTimeLeft(submittedAt, now);
}

export function ReviewTimer({ submittedAt }: { submittedAt: string }) {
  const left = useReviewTimeLeft(submittedAt);
  return (
    <Pill tone={left.tone}>
      {left.overdue ? "Overdue" : `${left.label} left`}
    </Pill>
  );
}

export function ReviewBanner({ submittedAt }: { submittedAt: string }) {
  const left = useReviewTimeLeft(submittedAt);
  const danger = left.overdue || left.tone === "danger";
  const warning = !danger && left.tone === "warning";
  const Icon = danger ? AlertTriangle : Clock;

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs sm:items-center sm:px-4 sm:py-3 sm:text-sm",
        danger
          ? "border-destructive/40 bg-destructive/5 text-foreground dark:border-destructive/50 dark:bg-destructive/10"
          : warning
            ? "border-amber-300/90 bg-amber-50/90 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/45 dark:text-amber-100"
            : "border-border bg-muted/40 text-foreground",
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 h-4 w-4 shrink-0 sm:mt-0",
          danger
            ? "text-destructive"
            : warning
              ? "text-amber-600 dark:text-amber-400"
              : "text-muted-foreground",
        )}
        aria-hidden
      />
      <p className="min-w-0 flex-1 break-words leading-relaxed">
        {left.overdue
          ? "This verification review is past the 24-hour target."
          : `Review within ${left.label} to meet the 24-hour target.`}
      </p>
    </div>
  );
}
