"use client";

/**
 * Interactive 6-tip safety accordion for /safety (§10.1 #7).
 */
import { AnimatePresence, m } from "framer-motion";
import { useState } from "react";
import { ChevronDown } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export function SafetyTipsAccordion({
  tips,
}: {
  tips: readonly { title: string; detail: string }[];
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="divide-y divide-border rounded-[20px] border border-border bg-card">
      {tips.map((tip, idx) => {
        const open = openIdx === idx;
        return (
          <div key={tip.title}>
            <button
              type="button"
              onClick={() => setOpenIdx(open ? null : idx)}
              aria-expanded={open}
              className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-surface-raised/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-semibold text-accent-text">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <span className="text-base font-semibold text-foreground">
                  {tip.title}
                </span>
              </span>
              <ChevronDown
                className={cn(
                  "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
                  open && "rotate-180 text-accent",
                )}
              />
            </button>
            <AnimatePresence initial={false}>
              {open ? (
                <m.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden"
                >
                  <p className="px-6 pb-5 pl-14 text-[15px] leading-relaxed text-muted-foreground">
                    {tip.detail}
                  </p>
                </m.div>
              ) : null}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
