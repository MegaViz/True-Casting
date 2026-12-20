"use client";

/**
 * Top-right notification bell popover: live unread badge, All/Unread filter tabs,
 * per-item and bulk mark-as-read, inline pagination, refresh, and settings link.
 */
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { NotificationBellSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import {
  Bell,
  BellRing,
  Briefcase,
  Check,
  CheckCheck,
  FileText,
  HelpCircle,
  type IconComponent,
  Inbox,
  MessageSquare,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wallet,
} from "@/components/ui/icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinners";
import { TabBar } from "@/components/ui/tab-bar";
import type { AppNotification } from "@/lib/api/types";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  type PortalArea,
  useMarkNotificationsRead,
  useNotifications,
  useUnreadCount,
  webPathForDeepLink,
} from "@/services/notifications";

type FilterMode = "all" | "unread";

interface NotificationMeta {
  icon: IconComponent;
  label: string;
  badgeClass: string;
}

const META_RULES: { prefix: string[]; meta: NotificationMeta }[] = [
  {
    prefix: [
      "application.",
      "applicants.",
      "negotiation.",
      "audition.",
      "invitation.",
    ],
    meta: {
      icon: FileText,
      label: "Applications",
      badgeClass: "bg-info-muted text-info",
    },
  },
  {
    prefix: ["chat.", "agreed_terms."],
    meta: {
      icon: MessageSquare,
      label: "Messages",
      badgeClass: "bg-brand/10 text-brand",
    },
  },
  {
    prefix: ["listing.match"],
    meta: {
      icon: Sparkles,
      label: "Match",
      badgeClass: "bg-warning-muted text-warning",
    },
  },
  {
    prefix: ["listing."],
    meta: {
      icon: Briefcase,
      label: "Listing",
      badgeClass: "bg-surface-raised text-foreground/80",
    },
  },
  {
    prefix: [
      "company.rejected",
      "company.rep_id_rejected",
      "kyc.rejected",
      "guardian.rejected",
      "listing.rejected",
      "listing.removed",
    ],
    meta: {
      icon: ShieldAlert,
      label: "Action needed",
      badgeClass: "bg-destructive/10 text-destructive",
    },
  },
  {
    prefix: ["kyc.", "guardian.", "company."],
    meta: {
      icon: ShieldCheck,
      label: "Verification",
      badgeClass: "bg-success-muted text-success",
    },
  },
  {
    prefix: ["credits.", "payment.", "invoice."],
    meta: {
      icon: Wallet,
      label: "Billing",
      badgeClass: "bg-warning-muted text-warning",
    },
  },
  {
    prefix: ["admin."],
    meta: {
      icon: ShieldAlert,
      label: "Admin alert",
      badgeClass: "bg-brand/10 text-brand",
    },
  },
  {
    prefix: ["support."],
    meta: {
      icon: HelpCircle,
      label: "Support",
      badgeClass: "bg-info-muted text-info",
    },
  },
  {
    prefix: ["account.", "report."],
    meta: {
      icon: TriangleAlert,
      label: "Account",
      badgeClass: "bg-warning-muted text-warning",
    },
  },
];

const DEFAULT_META: NotificationMeta = {
  icon: BellRing,
  label: "Update",
  badgeClass: "bg-surface-raised text-muted-foreground",
};

function notificationMeta(type: string): NotificationMeta {
  for (const rule of META_RULES) {
    if (rule.prefix.some((p) => type.startsWith(p))) return rule.meta;
  }
  return DEFAULT_META;
}

function preferencesHrefFor(area: PortalArea): string {
  if (area === "admin")
    return "/admin/settings/notifications#notification-preferences";
  const base = area === "member" ? "/home" : "/company";
  return `${base}/settings/account#notification-preferences`;
}

function emptyCopyFor(area: PortalArea, filter: FilterMode) {
  if (filter === "unread") {
    return {
      title: "No unread notifications",
      description:
        "You have read all recent updates. Switch to All to review older activity.",
    };
  }
  if (area === "admin") {
    return {
      title: "No alerts right now",
      description:
        "Verification queues, listing reviews and moderation alerts appear here.",
    };
  }
  if (area === "member") {
    return {
      title: "You're all caught up",
      description:
        "Updates about your applications, messages and verification appear here.",
    };
  }
  return {
    title: "You're all caught up",
    description:
      "Updates about listings, applicants, messages and billing appear here.",
  };
}

function NotificationRow({
  item,
  isMarking,
  onOpen,
  onMarkRead,
}: {
  item: AppNotification;
  isMarking: boolean;
  onOpen: (item: AppNotification) => void;
  onMarkRead: (id: string) => void;
}) {
  const meta = notificationMeta(item.type);
  const TypeIcon = meta.icon;

  return (
    <li
      className={cn(
        "group relative flex items-start gap-2 px-3 py-2.5 transition-colors hover:bg-hover/65",
        !item.read && "bg-surface-raised/65",
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(item)}
        className="flex min-w-0 flex-1 items-start gap-2.5 rounded-md p-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span
          aria-hidden
          className={cn(
            "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
            meta.badgeClass,
          )}
        >
          <TypeIcon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="flex items-center gap-1.5">
            {!item.read && (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand"
                aria-hidden
              />
            )}
            <span
              className={cn(
                "truncate text-sm leading-snug",
                item.read
                  ? "font-medium text-foreground/85"
                  : "font-semibold text-foreground",
              )}
            >
              {!item.read && <span className="sr-only">Unread: </span>}
              {item.title}
            </span>
          </span>
          <span className="line-clamp-2 block text-xs leading-relaxed text-muted-foreground">
            {item.body}
          </span>
          <span className="flex items-center gap-1.5 pt-0.5 text-xs text-muted-foreground/80">
            <span>{meta.label}</span>
            <span aria-hidden>·</span>
            <time dateTime={item.createdAt}>
              {formatRelative(item.createdAt)}
            </time>
          </span>
        </span>
      </button>

      {!item.read && (
        <button
          type="button"
          disabled={isMarking}
          onClick={() => onMarkRead(item.id)}
          aria-label={`Mark "${item.title}" as read`}
          title="Mark as read"
          className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          {isMarking ? (
            <Spinner size="xs" aria-hidden="true" />
          ) : (
            <Check className="h-3.5 w-3.5" aria-hidden />
          )}
        </button>
      )}
    </li>
  );
}

function EmptyNotifications({
  area,
  filter,
  unreadCount,
  hasLoadedItems,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  onShowAll,
}: {
  area: PortalArea;
  filter: FilterMode;
  unreadCount: number;
  hasLoadedItems: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  onShowAll: () => void;
}) {
  const empty = emptyCopyFor(area, filter);
  return (
    <div className="flex flex-col items-center gap-2 px-5 py-8 text-center">
      <span
        aria-hidden
        className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-raised text-muted-foreground"
      >
        <Inbox className="h-5 w-5" />
      </span>
      <div className="space-y-0.5">
        <p className="text-sm font-medium text-foreground">{empty.title}</p>
        <p className="max-w-[26ch] text-xs leading-relaxed text-muted-foreground">
          {empty.description}
        </p>
      </div>
      {filter === "unread" && unreadCount > 0 && hasNextPage ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          loading={isFetchingNextPage}
          onClick={onLoadMore}
        >
          Load older notifications
        </Button>
      ) : filter === "unread" && hasLoadedItems ? (
        <Button type="button" size="sm" variant="ghost" onClick={onShowAll}>
          Show all notifications
        </Button>
      ) : null}
    </div>
  );
}

function NotificationFeed({
  area,
  filter,
  items,
  totalLoaded,
  unreadCount,
  isLoading,
  error,
  hasNextPage,
  isFetchingNextPage,
  pendingIds,
  onRetry,
  onLoadMore,
  onShowAll,
  onOpen,
  onMarkRead,
}: {
  area: PortalArea;
  filter: FilterMode;
  items: AppNotification[];
  totalLoaded: number;
  unreadCount: number;
  isLoading: boolean;
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  pendingIds: string[];
  onRetry: () => void;
  onLoadMore: () => void;
  onShowAll: () => void;
  onOpen: (item: AppNotification) => void;
  onMarkRead: (id: string) => void;
}) {
  if (isLoading) return <NotificationBellSkeleton />;
  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-2 px-4 py-8 text-center"
      >
        <TriangleAlert className="h-5 w-5 text-destructive" aria-hidden />
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-foreground">
            Could not load notifications
          </p>
          <p className="text-xs text-muted-foreground">
            Check your connection and try again.
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <EmptyNotifications
        area={area}
        filter={filter}
        unreadCount={unreadCount}
        hasLoadedItems={totalLoaded > 0}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        onLoadMore={onLoadMore}
        onShowAll={onShowAll}
      />
    );
  }
  return (
    <>
      <ul className="divide-y divide-border/70">
        {items.map((item) => (
          <NotificationRow
            key={item.id}
            item={item}
            isMarking={pendingIds.includes(item.id)}
            onOpen={onOpen}
            onMarkRead={onMarkRead}
          />
        ))}
      </ul>
      {hasNextPage && (
        <div className="border-t border-border/70 px-3 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full text-xs text-muted-foreground hover:text-foreground"
            loading={isFetchingNextPage}
            onClick={onLoadMore}
          >
            Load older notifications
          </Button>
        </div>
      )}
    </>
  );
}

function NotificationHeader({
  headingId,
  count,
  filter,
  onFilterChange,
  isRefetching,
  pendingAll,
  markReadError,
  onRefresh,
  onMarkAllRead,
}: {
  headingId: string;
  count: number;
  filter: FilterMode;
  onFilterChange: (next: FilterMode) => void;
  isRefetching: boolean;
  pendingAll: boolean;
  markReadError: boolean;
  onRefresh: () => void;
  onMarkAllRead: () => void;
}) {
  return (
    <header className="space-y-2.5 border-b border-border/80 bg-surface-raised/35 px-3.5 pt-3 pb-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            id={headingId}
            className="text-sm font-semibold tracking-tight text-foreground"
          >
            Notifications
          </h2>
          {count > 0 && (
            <span className="inline-flex items-center rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand tabular-nums">
              {count} unread
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onRefresh}
            disabled={isRefetching}
            aria-label="Refresh notifications"
            title="Refresh notifications"
            className="text-muted-foreground hover:text-foreground"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isRefetching && "animate-spin")}
              aria-hidden
            />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={count === 0 || pendingAll}
            loading={pendingAll}
            onClick={onMarkAllRead}
            className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            {!pendingAll && <CheckCheck className="h-3.5 w-3.5" aria-hidden />}
            Mark all read
          </Button>
        </div>
      </div>

      <TabBar
        label="Filter notifications"
        size="sm"
        fullWidth
        value={filter}
        onChange={onFilterChange}
        items={[
          { value: "all", label: "All" },
          { value: "unread", label: "Unread", count },
        ]}
      />

      {markReadError && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
        >
          Could not update read status. Please try again.
        </p>
      )}
    </header>
  );
}

export function NotificationBell({
  area = "company",
  align = "end",
}: {
  area?: PortalArea;
  align?: "start" | "center" | "end";
}) {
  const router = useRouter();
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<FilterMode>("all");
  const unread = useUnreadCount();
  const list = useNotifications();
  const markRead = useMarkNotificationsRead();

  const count = unread.data?.notifications ?? 0;
  const items =
    filter === "unread" ? list.items.filter((n) => !n.read) : list.items;
  const pendingAll =
    markRead.isPending &&
    Boolean(markRead.variables && "all" in markRead.variables);
  const pendingIds =
    markRead.isPending && markRead.variables && "ids" in markRead.variables
      ? markRead.variables.ids
      : [];

  const handleOpenItem = (item: AppNotification) => {
    if (!item.read) markRead.mutate({ ids: [item.id] });
    setOpen(false);
    router.push(webPathForDeepLink(item.deepLink, area) as Route);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) markRead.reset();
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center sm:h-8 sm:w-8 rounded-md border border-border/80 bg-surface text-foreground shadow-2xs transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:border-border-strong data-[state=open]:bg-surface-raised"
          aria-label={
            count > 0 ? `Notifications, ${count} unread` : "Notifications"
          }
          title={
            count > 0 ? `Notifications (${count} unread)` : "Notifications"
          }
        >
          <Bell className="h-4 w-4 text-foreground" aria-hidden />
          {count > 0 && (
            <span
              aria-hidden
              className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-semibold leading-none text-brand-foreground tabular-nums ring-2 ring-background"
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent
        align={align}
        sideOffset={8}
        collisionPadding={8}
        aria-labelledby={headingId}
        className="w-[min(calc(100vw-1rem),26rem)] overflow-hidden rounded-xl border border-border bg-popover p-0 text-popover-foreground shadow-lg"
      >
        <NotificationHeader
          headingId={headingId}
          count={count}
          filter={filter}
          onFilterChange={setFilter}
          isRefetching={list.isRefetching}
          pendingAll={pendingAll}
          markReadError={markRead.isError}
          onRefresh={() => {
            void list.refetch();
            void unread.refetch();
          }}
          onMarkAllRead={() => count > 0 && markRead.mutate({ all: true })}
        />

        <div
          role="tabpanel"
          aria-label={
            filter === "unread" ? "Unread notifications" : "All notifications"
          }
          className="max-h-[min(60vh,24rem)] overflow-y-auto overscroll-contain"
        >
          <NotificationFeed
            area={area}
            filter={filter}
            items={items}
            totalLoaded={list.items.length}
            unreadCount={count}
            isLoading={list.isLoading}
            error={list.error}
            hasNextPage={Boolean(list.hasNextPage)}
            isFetchingNextPage={list.isFetchingNextPage}
            pendingIds={pendingIds}
            onRetry={() => void list.refetch()}
            onLoadMore={() => void list.fetchNextPage()}
            onShowAll={() => setFilter("all")}
            onOpen={handleOpenItem}
            onMarkRead={(id) => markRead.mutate({ ids: [id] })}
          />
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-border bg-surface-raised/45 px-3.5 py-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {count > 0 ? `${count} unread` : "All caught up"}
          </span>
          <Link
            href={preferencesHrefFor(area) as Route}
            onClick={() => setOpen(false)}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden />
            Notification preferences
          </Link>
        </footer>
      </PopoverContent>
    </Popover>
  );
}
