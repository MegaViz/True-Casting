import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type EmptyIllustration =
  | "inbox"
  | "messages"
  | "payments"
  | "people"
  | "projects"
  | "records"
  | "reports"
  | "tasks";

interface EmptyStateProps {
  illustration: EmptyIllustration;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  illustration,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col items-center justify-center px-4 text-center",
        compact ? "py-6" : "py-12 sm:py-16",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mb-2 block aspect-[7/4] max-w-full shrink-0 bg-foreground mask-contain mask-center mask-no-repeat",
          compact ? "w-26" : "w-32 sm:w-36",
        )}
        style={{ maskImage: `url(/images/empty-states/${illustration}.svg)` }}
      />
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
