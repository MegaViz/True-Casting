"use client";

/**
 * Verified badge for ID-verified talent profiles.
 */
import { BadgeCheck } from "@/components/ui/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function VerifiedTick({
  label = "ID verified",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="img"
          aria-label={label}
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-full align-middle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
        >
          <BadgeCheck
            className="h-[1.05em] w-[1.05em] text-sky-500 dark:text-sky-400"
            strokeWidth={2.2}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
