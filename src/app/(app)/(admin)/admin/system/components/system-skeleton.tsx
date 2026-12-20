"use client";

import { Skeleton } from "@/components/ui/skeleton";

const ITEMS_3 = [0, 1, 2] as const;
const ITEMS_4 = [0, 1, 2, 3] as const;

export function SystemHealthSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-busy="true"
      aria-label="Loading system health"
    >
      <div className="rounded-xl border border-border/90 bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-3.5 w-72 max-w-full" delay={40} />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-24" delay={60} />
            <Skeleton className="h-8 w-28" delay={90} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((col) => (
          <div
            key={`sys-col-${col}`}
            className="rounded-xl border border-border/90 bg-card"
          >
            <div className="border-b border-border/70 px-4 py-3">
              <Skeleton className="h-4 w-36" delay={col * 40} />
            </div>
            <div className="divide-y divide-border/70 p-4">
              {ITEMS_3.map((row) => (
                <div
                  key={`sys-row-${col}-${row}`}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="space-y-1.5">
                    <Skeleton
                      className="h-4 w-36"
                      delay={(col * 3 + row) * 35}
                    />
                    <Skeleton
                      className="h-3 w-56 max-w-full"
                      delay={(col * 3 + row) * 35 + 20}
                    />
                  </div>
                  <Skeleton
                    className="h-5 w-20"
                    rounded="full"
                    delay={(col * 3 + row) * 35 + 30}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="rounded-xl border border-border/90 bg-card p-5">
          <Skeleton className="mb-3 h-4 w-44" />
          <div className="space-y-2.5">
            {ITEMS_4.map((i) => (
              <Skeleton
                key={`del-${i}`}
                className="h-10 w-full"
                delay={i * 40}
              />
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-border/90 bg-card p-5">
          <Skeleton className="mb-3 h-4 w-40" />
          <div className="space-y-2.5">
            {ITEMS_4.map((i) => (
              <Skeleton
                key={`cfg-${i}`}
                className="h-9 w-full"
                delay={i * 40}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
