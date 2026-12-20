"use client";

/**
 * Domain-specific skeleton compositions matching the exact layout geometry of
 * each screen across the talent area, company portal, and admin panel.
 */
import { Skeleton } from "@/components/ui/skeleton";

const ITEMS_3 = [0, 1, 2] as const;
const ITEMS_4 = [0, 1, 2, 3] as const;
const ITEMS_5 = [0, 1, 2, 3, 4] as const;
const ITEMS_6 = [0, 1, 2, 3, 4, 5] as const;
const ITEMS_8 = [0, 1, 2, 3, 4, 5, 6, 7] as const;
const CHART_BAR_HEIGHTS = [
  "h-14",
  "h-24",
  "h-16",
  "h-32",
  "h-20",
  "h-36",
  "h-28",
  "h-40",
  "h-24",
  "h-18",
  "h-32",
  "h-44",
  "h-28",
  "h-20",
  "h-36",
  "h-24",
] as const;

function CardShell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-border/90 bg-card p-5 ${className}`}
    >
      {children}
    </div>
  );
}

function PageHeaderSkeleton({
  actions = 0,
  subtitle = true,
}: {
  actions?: number;
  subtitle?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 pb-1 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2">
        <Skeleton className="h-7 w-52" />
        {subtitle && <Skeleton className="h-4 w-72 max-w-full" delay={50} />}
      </div>
      {actions > 0 && (
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: actions }, (_v, i) => (
            <Skeleton key={`act-${i}`} className="h-9 w-28" delay={i * 40} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Talent feed cards (Brand Collabs / Casting Calls). */
export function FeedListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid gap-3 md:grid-cols-2"
      role="status"
      aria-busy="true"
      aria-label="Loading feed"
    >
      {Array.from({ length: count }, (_v, i) => (
        <div
          key={`feed-${i}`}
          className="rounded-xl border border-border bg-card p-4"
        >
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-5 w-24" rounded="full" delay={i * 55} />
            <Skeleton className="h-5 w-16" rounded="full" delay={i * 55 + 30} />
          </div>
          <Skeleton className="mt-3 h-6 w-2/3" delay={i * 55 + 40} />
          <Skeleton className="mt-1.5 h-4 w-40" delay={i * 55 + 60} />
          <div className="mt-4 flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-28" delay={i * 55 + 75} />
            <Skeleton className="h-3.5 w-36" delay={i * 55 + 90} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Listing detail / edit / preview page skeleton. */
export function ListingDetailSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-busy="true"
      aria-label="Loading listing"
    >
      <PageHeaderSkeleton actions={2} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_21rem]">
        <CardShell>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-5 w-24" rounded="full" />
              <Skeleton className="h-5 w-20" rounded="full" delay={40} />
            </div>
            <Skeleton className="h-6 w-3/4" delay={60} />
            <Skeleton className="h-4 w-44" delay={80} />
            <div className="space-y-2 pt-1">
              <Skeleton className="h-4 w-full" delay={100} />
              <Skeleton className="h-4 w-11/12" delay={120} />
              <Skeleton className="h-4 w-2/3" delay={140} />
            </div>
            <div className="grid gap-3 pt-2 sm:grid-cols-3">
              {ITEMS_6.map((i) => (
                <div key={`meta-${i}`} className="space-y-1.5">
                  <Skeleton className="h-3 w-20" delay={i * 35} />
                  <Skeleton className="h-4 w-28" delay={i * 35 + 25} />
                </div>
              ))}
            </div>
          </div>
        </CardShell>
        <CardShell>
          <Skeleton className="mb-3 h-5 w-32" />
          <div className="space-y-2">
            <Skeleton className="h-9 w-full" delay={40} />
            <Skeleton className="h-20 w-full" delay={80} />
          </div>
        </CardShell>
      </div>
    </div>
  );
}

/** Talent My Applications list skeleton (4-column status strip + cards). */
export function ApplicationsListSkeleton() {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-busy="true"
      aria-label="Loading applications"
    >
      <div className="grid grid-cols-4 gap-2 rounded-lg border border-border bg-card p-3">
        {ITEMS_4.map((i) => (
          <div
            key={`stat-${i}`}
            className="flex flex-col items-center gap-1.5 py-1"
          >
            <Skeleton className="h-6 w-10" delay={i * 45} />
            <Skeleton className="h-3 w-16" delay={i * 45 + 25} />
          </div>
        ))}
      </div>
      <FeedListSkeleton count={3} />
    </div>
  );
}

/** Application detail skeleton (used by talent & company application detail). */
export function ApplicationDetailSkeleton() {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-busy="true"
      aria-label="Loading application"
    >
      <PageHeaderSkeleton actions={3} />
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          <CardShell>
            <Skeleton className="mb-4 h-5 w-28" />
            <div className="grid gap-4 sm:grid-cols-2">
              {ITEMS_4.map((i) => (
                <div key={`def-${i}`} className="space-y-1.5">
                  <Skeleton className="h-3 w-20" delay={i * 40} />
                  <Skeleton className="h-5 w-32" delay={i * 40 + 25} />
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <Skeleton className="h-3 w-14" delay={140} />
              <Skeleton className="h-4 w-full" delay={160} />
              <Skeleton className="h-4 w-4/5" delay={180} />
            </div>
          </CardShell>
          <CardShell>
            <div className="flex items-center gap-4">
              <Skeleton className="size-16 shrink-0" rounded="full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-4 w-32" delay={40} />
                <div className="flex gap-1.5">
                  <Skeleton className="h-5 w-20" rounded="full" delay={70} />
                  <Skeleton className="h-5 w-16" rounded="full" delay={90} />
                </div>
              </div>
            </div>
          </CardShell>
        </div>
        <div className="space-y-4">
          <CardShell>
            <Skeleton className="mb-4 h-5 w-24" />
            <div className="space-y-3 border-l border-border pl-4">
              {ITEMS_3.map((i) => (
                <div key={`tl-${i}`} className="space-y-1">
                  <Skeleton className="h-4 w-28" delay={i * 50} />
                  <Skeleton className="h-3 w-36" delay={i * 50 + 25} />
                </div>
              ))}
            </div>
          </CardShell>
        </div>
      </div>
    </div>
  );
}

/** Talent profile page skeleton. */
export function ProfilePageSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-busy="true"
      aria-label="Loading profile"
    >
      <PageHeaderSkeleton actions={1} />
      <div className="grid items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <CardShell>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Skeleton className="size-16 shrink-0" rounded="full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-4 w-28" delay={40} />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Skeleton className="h-5 w-20" rounded="full" delay={80} />
              <Skeleton className="h-5 w-24" rounded="full" delay={100} />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              {ITEMS_4.map((i) => (
                <div key={`stat-${i}`} className="space-y-1.5">
                  <Skeleton className="h-3 w-16" delay={i * 40} />
                  <Skeleton className="h-5 w-24" delay={i * 40 + 20} />
                </div>
              ))}
            </div>
          </div>
        </CardShell>
        <div className="grid gap-3 md:grid-cols-2">
          {ITEMS_4.map((i) => (
            <CardShell key={`sec-${i}`}>
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-36" delay={i * 45} />
                <Skeleton className="h-8 w-16" delay={i * 45 + 25} />
              </div>
              <Skeleton className="mt-3 h-4 w-48" delay={i * 45 + 45} />
            </CardShell>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Compact list rows (Company dashboard recent listings/messages, notifications, sessions). */
export function CompactListSkeleton({
  rows = 4,
  showAvatar = false,
}: {
  rows?: number;
  showAvatar?: boolean;
}) {
  return (
    <div
      className="divide-y divide-border"
      role="status"
      aria-busy="true"
      aria-label="Loading items"
    >
      {Array.from({ length: rows }, (_v, i) => (
        <div key={`row-${i}`} className="flex items-center gap-3 py-2.5">
          {showAvatar && (
            <Skeleton
              className="size-9 shrink-0"
              rounded="full"
              delay={i * 45}
            />
          )}
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-4 w-3/5" delay={i * 45} />
            <Skeleton className="h-3 w-2/5" delay={i * 45 + 25} />
          </div>
          <Skeleton
            className="h-5 w-16 shrink-0"
            rounded="full"
            delay={i * 45 + 40}
          />
        </div>
      ))}
    </div>
  );
}

/** Talent search 3-column card grid skeleton. */
export function TalentSearchGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      role="status"
      aria-busy="true"
      aria-label="Loading talent"
    >
      {Array.from({ length: count }, (_v, i) => (
        <li
          key={`talent-${i}`}
          className="flex flex-col rounded-lg border border-border bg-card p-3"
        >
          <div className="flex items-center gap-3">
            <Skeleton
              className="size-12 shrink-0"
              rounded="full"
              delay={i * 45}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-3/4" delay={i * 45 + 20} />
              <Skeleton className="h-3 w-1/2" delay={i * 45 + 40} />
            </div>
          </div>
          <div className="mt-3 flex gap-1.5">
            <Skeleton className="h-5 w-12" rounded="full" delay={i * 45 + 55} />
            <Skeleton className="h-5 w-20" rounded="full" delay={i * 45 + 70} />
          </div>
          <Skeleton className="mt-3 h-3 w-36" delay={i * 45 + 85} />
          <div className="mt-4 flex justify-end gap-2 pt-2">
            <Skeleton className="h-8 w-24" delay={i * 45 + 95} />
            <Skeleton className="h-8 w-16" delay={i * 45 + 110} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Talent profile (company view) skeleton. */
export function TalentProfileSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-busy="true"
      aria-label="Loading talent profile"
    >
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div className="space-y-4 p-5">
          <div className="flex items-start gap-4">
            <Skeleton className="h-18 w-18 shrink-0" rounded="lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-36" delay={40} />
              <div className="flex gap-1.5 pt-0.5">
                <Skeleton className="h-5 w-24" rounded="full" delay={70} />
                <Skeleton className="h-5 w-28" rounded="full" delay={90} />
              </div>
            </div>
          </div>
          <Skeleton className="h-3.5 w-52" delay={100} />
        </div>
        <div className="grid grid-cols-2 divide-x divide-border/70 border-t border-border/70 bg-surface-raised/55 sm:grid-cols-4">
          {ITEMS_4.map((i) => (
            <div key={`info-${i}`} className="space-y-1.5 px-4 py-3">
              <Skeleton className="h-3 w-16" delay={i * 40} />
              <Skeleton className="h-5 w-20" delay={i * 40 + 20} />
            </div>
          ))}
        </div>
      </div>
      <CardShell>
        <Skeleton className="mb-3 h-4 w-28" />
        <div className="space-y-3">
          {ITEMS_3.map((i) => (
            <div key={`soc-${i}`} className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 shrink-0" rounded="md" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-32" delay={i * 35} />
                <Skeleton className="h-3 w-44" delay={i * 35 + 15} />
              </div>
              <Skeleton className="h-5 w-20" rounded="full" />
            </div>
          ))}
        </div>
      </CardShell>
      <CardShell>
        <Skeleton className="mb-4 h-4 w-28" />
        <div className="grid gap-2.5 sm:grid-cols-2">
          {ITEMS_4.map((i) => (
            <Skeleton
              key={`rate-${i}`}
              className="h-12 w-full"
              rounded="md"
              delay={i * 40}
            />
          ))}
        </div>
      </CardShell>
    </div>
  );
}

/** Shortlists index skeleton. */
export function ShortlistsSkeleton() {
  return (
    <ul
      className="grid gap-3.5 sm:grid-cols-2 2xl:grid-cols-3"
      role="status"
      aria-busy="true"
      aria-label="Loading shortlists"
    >
      {ITEMS_4.map((i) => (
        <li
          key={`sl-${i}`}
          className="space-y-3 rounded-xl border border-border bg-card p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-5 w-40" delay={i * 50} />
              <Skeleton className="h-3 w-28" delay={i * 50 + 25} />
            </div>
            <Skeleton className="h-5 w-10" rounded="full" delay={i * 50 + 35} />
          </div>
          <Skeleton className="h-10 w-full" delay={i * 50 + 45} />
          <div className="flex items-center justify-between pt-1">
            <Skeleton className="h-8 w-16" delay={i * 50 + 60} />
            <Skeleton className="h-8 w-16" delay={i * 50 + 75} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Single shortlist detail skeleton (2-column grid of talent cards + note forms). */
export function ShortlistDetailSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-busy="true"
      aria-label="Loading shortlist"
    >
      <PageHeaderSkeleton actions={1} />
      <ul className="grid gap-3 md:grid-cols-2">
        {ITEMS_4.map((i) => (
          <li
            key={`entry-${i}`}
            className="space-y-3 rounded-lg border border-border bg-card p-4"
          >
            <div className="flex items-start gap-4">
              <Skeleton
                className="size-16 shrink-0"
                rounded="full"
                delay={i * 45}
              />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-40" delay={i * 45 + 20} />
                <Skeleton className="h-4 w-32" delay={i * 45 + 40} />
              </div>
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-8 flex-1" delay={i * 45 + 60} />
              <Skeleton className="h-8 w-16" delay={i * 45 + 75} />
            </div>
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-24" delay={i * 45 + 90} />
              <div className="flex gap-2">
                <Skeleton className="h-8 w-18" delay={i * 45 + 100} />
                <Skeleton className="h-8 w-16" delay={i * 45 + 115} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Buy credits & plans catalog skeleton. */
export function BuyCreditsSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-busy="true"
      aria-label="Loading packages"
    >
      <CardShell>
        <Skeleton className="mb-4 h-5 w-28" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ITEMS_3.map((i) => (
            <div
              key={`pack-${i}`}
              className="space-y-3 rounded-lg border border-border p-4"
            >
              <Skeleton className="h-4 w-28" delay={i * 50} />
              <Skeleton className="h-7 w-32" delay={i * 50 + 25} />
              <Skeleton className="h-4 w-20" delay={i * 50 + 45} />
              <Skeleton className="h-3 w-32" delay={i * 50 + 60} />
              <Skeleton className="mt-2 h-9 w-full" delay={i * 50 + 80} />
            </div>
          ))}
        </div>
      </CardShell>
      <CardShell>
        <Skeleton className="mb-4 h-5 w-32" />
        <div className="grid gap-4 sm:grid-cols-2">
          {ITEMS_4.map((i) => (
            <div key={`bill-${i}`} className="space-y-1.5">
              <Skeleton className="h-3.5 w-24" delay={i * 40} />
              <Skeleton className="h-9 w-full" delay={i * 40 + 20} />
            </div>
          ))}
        </div>
      </CardShell>
    </div>
  );
}

/** Chat thread list skeleton. */
export function ChatListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div
      className="divide-y divide-border"
      role="status"
      aria-busy="true"
      aria-label="Loading conversations"
    >
      {Array.from({ length: rows }, (_v, i) => (
        <div key={`thread-${i}`} className="flex items-start gap-3 px-3 py-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-32" delay={i * 45} />
              <Skeleton className="h-3 w-12" delay={i * 45 + 20} />
            </div>
            <Skeleton className="h-3 w-40" delay={i * 45 + 35} />
            <Skeleton className="h-3 w-52 max-w-full" delay={i * 45 + 50} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Chat message bubbles skeleton. */
export function ChatMessagesSkeleton() {
  return (
    <div
      className="space-y-3 py-2"
      role="status"
      aria-busy="true"
      aria-label="Loading messages"
    >
      <div className="flex justify-start">
        <Skeleton className="h-14 w-64 max-w-[75%] rounded-lg" delay={0} />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-12 w-52 max-w-[75%] rounded-lg" delay={60} />
      </div>
      <div className="flex justify-start">
        <Skeleton className="h-16 w-72 max-w-[75%] rounded-lg" delay={120} />
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-10 w-44 max-w-[75%] rounded-lg" delay={180} />
      </div>
    </div>
  );
}

/** Full conversation pane skeleton (header + messages + terms sidebar). */
export function ChatConversationSkeleton() {
  return (
    <div
      className="flex h-full min-h-0 flex-col"
      role="status"
      aria-busy="true"
      aria-label="Loading conversation"
    >
      <div className="flex items-center gap-3 border-b border-border px-3 py-2.5">
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-48" delay={40} />
        </div>
        <Skeleton className="h-8 w-8" rounded="md" />
      </div>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_18rem]">
        <div className="p-3">
          <ChatMessagesSkeleton />
        </div>
        <aside className="hidden border-l border-border p-3 lg:block">
          <AgreedTermsSkeleton />
        </aside>
      </div>
    </div>
  );
}

/** Compact agreed terms skeleton inside chat sidebar. */
export function AgreedTermsSkeleton() {
  return (
    <div
      className="space-y-3"
      role="status"
      aria-busy="true"
      aria-label="Loading terms"
    >
      <div className="space-y-2 rounded-md border border-border p-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-5 w-16" rounded="full" />
        </div>
        <Skeleton className="h-6 w-24" delay={40} />
        <Skeleton className="h-3.5 w-full" delay={70} />
        <Skeleton className="h-3.5 w-4/5" delay={100} />
      </div>
    </div>
  );
}

/** Compact notification dropdown skeleton. */
export function NotificationBellSkeleton() {
  return (
    <div
      className="divide-y divide-border/70"
      role="status"
      aria-busy="true"
      aria-label="Loading notifications"
    >
      {ITEMS_3.map((i) => (
        <div key={`nb-${i}`} className="flex items-start gap-2.5 px-3.5 py-3">
          <Skeleton
            className="mt-0.5 h-8 w-8 shrink-0"
            rounded="lg"
            delay={i * 45}
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-3/5" delay={i * 45} />
            <Skeleton className="h-3 w-full" delay={i * 45 + 25} />
            <Skeleton className="h-2.5 w-24" delay={i * 45 + 45} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Bar chart skeleton with varied-height vertical columns. */
export function BarChartSkeleton({ title }: { title?: string }) {
  return (
    <div
      className="space-y-3"
      role="status"
      aria-busy="true"
      aria-label="Loading chart"
    >
      {title ? (
        <p className="text-sm font-medium text-foreground">{title}</p>
      ) : (
        <Skeleton className="h-4 w-44" />
      )}
      <div className="flex h-52 items-end gap-1.5 border-b border-border pb-2 pt-4">
        {CHART_BAR_HEIGHTS.map((heightClass, i) => (
          <Skeleton
            key={`${heightClass}-${i}`}
            className={`flex-1 ${heightClass}`}
            rounded="sm"
            delay={i * 25}
          />
        ))}
      </div>
    </div>
  );
}

/** Admin overview dashboard skeleton. */
export function AdminDashboardSkeleton() {
  return (
    <div
      className="space-y-6"
      role="status"
      aria-busy="true"
      aria-label="Loading admin dashboard"
    >
      <PageHeaderSkeleton />
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS_8.map((i) => (
          <CardShell key={`kpi-${i}`} className="p-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-28" delay={i * 35} />
              <Skeleton className="h-4 w-4" rounded="sm" delay={i * 35} />
            </div>
            <Skeleton className="mt-2.5 h-8 w-20" delay={i * 35 + 20} />
            <Skeleton className="mt-2 h-3 w-24" delay={i * 35 + 40} />
          </CardShell>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <CardShell>
          <Skeleton className="mb-4 h-5 w-32" />
          <div className="grid gap-3 sm:grid-cols-2">
            {ITEMS_8.map((i) => (
              <div
                key={`att-${i}`}
                className="rounded-xl border border-border/80 p-4"
              >
                <Skeleton className="h-3.5 w-36" delay={i * 30} />
                <Skeleton className="mt-2 h-7 w-12" delay={i * 30 + 20} />
              </div>
            ))}
          </div>
        </CardShell>
        <CardShell>
          <Skeleton className="mb-4 h-5 w-28" />
          <CompactListSkeleton rows={6} />
        </CardShell>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <CardShell>
          <BarChartSkeleton />
        </CardShell>
        <CardShell>
          <BarChartSkeleton />
        </CardShell>
      </div>
    </div>
  );
}

/** Admin Analytics skeleton (3 stat cards + chart + breakdown). */
export function AnalyticsPageSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-busy="true"
      aria-label="Loading analytics"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {ITEMS_3.map((i) => (
          <CardShell key={`akpi-${i}`} className="p-4">
            <Skeleton className="h-3.5 w-28" delay={i * 40} />
            <Skeleton className="mt-2 h-8 w-24" delay={i * 40 + 25} />
          </CardShell>
        ))}
      </div>
      <CardShell>
        <BarChartSkeleton />
      </CardShell>
    </div>
  );
}

/** Admin Verification detail skeleton. */
export function VerificationDetailSkeleton() {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-busy="true"
      aria-label="Loading verification"
    >
      <PageHeaderSkeleton actions={3} subtitle={false} />
      <CardShell>
        <Skeleton className="mb-4 h-5 w-28" />
        <div className="grid gap-4 sm:grid-cols-2">
          {ITEMS_6.map((i) => (
            <div key={`fact-${i}`} className="space-y-1.5">
              <Skeleton className="h-3 w-24" delay={i * 35} />
              <Skeleton className="h-4 w-40" delay={i * 35 + 20} />
            </div>
          ))}
        </div>
      </CardShell>
      <CardShell>
        <Skeleton className="mb-2 h-5 w-24" />
        <Skeleton className="mb-4 h-3.5 w-80 max-w-full" delay={40} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ITEMS_3.map((i) => (
            <Skeleton
              key={`doc-${i}`}
              className="aspect-square w-full"
              rounded="md"
              delay={i * 50}
            />
          ))}
        </div>
      </CardShell>
    </div>
  );
}

/** Admin User 360° detail skeleton. */
export function AdminUserDetailSkeleton() {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-busy="true"
      aria-label="Loading user"
    >
      <PageHeaderSkeleton actions={3} />
      <CardShell>
        <Skeleton className="mb-4 h-5 w-24" />
        <div className="grid gap-4 sm:grid-cols-2">
          {ITEMS_6.map((i) => (
            <div key={`u-${i}`} className="space-y-1.5">
              <Skeleton className="h-3 w-24" delay={i * 35} />
              <Skeleton className="h-4 w-44" delay={i * 35 + 20} />
            </div>
          ))}
        </div>
      </CardShell>
      <div className="flex gap-2 overflow-hidden">
        {ITEMS_5.map((i) => (
          <Skeleton
            key={`tab-${i}`}
            className="h-9 w-28 shrink-0"
            delay={i * 35}
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <CardShell>
          <Skeleton className="mb-3 h-5 w-24" />
          <CompactListSkeleton rows={4} />
        </CardShell>
        <CardShell>
          <Skeleton className="mb-3 h-5 w-28" />
          <CompactListSkeleton rows={4} />
        </CardShell>
      </div>
    </div>
  );
}

/** Admin Report detail skeleton. */
export function ReportDetailSkeleton() {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-busy="true"
      aria-label="Loading report"
    >
      <PageHeaderSkeleton actions={3} />
      <CardShell>
        <Skeleton className="mb-4 h-5 w-20" />
        <div className="grid gap-4 sm:grid-cols-2">
          {ITEMS_4.map((i) => (
            <div key={`rf-${i}`} className="space-y-1.5">
              <Skeleton className="h-3 w-28" delay={i * 40} />
              <Skeleton className="h-4 w-44" delay={i * 40 + 20} />
            </div>
          ))}
        </div>
      </CardShell>
      <CardShell>
        <Skeleton className="mb-4 h-5 w-40" />
        <ChatMessagesSkeleton />
      </CardShell>
    </div>
  );
}

/** Admin Pricing packs/plans rows skeleton. */
export function PricingListSkeleton() {
  return (
    <div
      className="divide-y divide-border"
      role="status"
      aria-busy="true"
      aria-label="Loading items"
    >
      {ITEMS_4.map((i) => (
        <div key={`pr-${i}`} className="flex flex-wrap items-center gap-3 py-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Skeleton className="h-4 w-48" delay={i * 45} />
            <Skeleton className="h-3 w-56" delay={i * 45 + 25} />
          </div>
          <Skeleton className="h-5 w-16" rounded="full" delay={i * 45 + 35} />
          <Skeleton className="h-8 w-16" delay={i * 45 + 50} />
        </div>
      ))}
    </div>
  );
}

/** Admin Team accounts & summary cards skeleton. */
export function TeamAccountsSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-busy="true"
      aria-label="Loading team"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {ITEMS_3.map((i) => (
          <CardShell key={`ts-${i}`} className="p-4">
            <Skeleton className="h-3.5 w-28" delay={i * 40} />
            <Skeleton className="mt-2 h-7 w-12" delay={i * 40 + 20} />
          </CardShell>
        ))}
      </div>
      <CardShell>
        <Skeleton className="mb-3 h-5 w-32" />
        <CompactListSkeleton rows={4} />
      </CardShell>
    </div>
  );
}

/** Admin Roles & permissions 2-column skeleton. */
export function RolesSkeleton() {
  return (
    <div
      className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
      role="status"
      aria-busy="true"
      aria-label="Loading roles"
    >
      <CardShell>
        <Skeleton className="mb-3 h-5 w-28" />
        <div className="space-y-2">
          {ITEMS_3.map((i) => (
            <Skeleton key={`r-${i}`} className="h-14 w-full" delay={i * 45} />
          ))}
        </div>
        <Skeleton className="mt-3 h-9 w-36" delay={140} />
      </CardShell>
      <CardShell>
        <Skeleton className="mb-4 h-5 w-36" />
        <Skeleton className="mb-4 h-10 w-full" delay={40} />
        <div className="grid gap-2 sm:grid-cols-2">
          {ITEMS_8.map((i) => (
            <Skeleton
              key={`perm-${i}`}
              className="h-10 w-full"
              delay={i * 30}
            />
          ))}
        </div>
      </CardShell>
    </div>
  );
}

/** Admin System health command deck skeleton. */
export function SystemHealthSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-busy="true"
      aria-label="Loading system health"
    >
      <CardShell className="p-4">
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
      </CardShell>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((col) => (
          <CardShell key={`sys-col-${col}`} className="p-0">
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
          </CardShell>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <CardShell>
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
        </CardShell>
        <CardShell>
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
        </CardShell>
      </div>
    </div>
  );
}
