"use client";

/** Three-pane inbox: thread list (filter/search/leads) + conversation + agreed terms. */
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Conversation, peerName } from "@/components/common/chat/conversation";
import { UnlockChatDialog } from "@/components/common/chat/unlock-chat-dialog";
import { ChatListSkeleton } from "@/components/common/skeletons";
import {
  TeamAvatar,
  TeamIdentity,
  TeamThread,
} from "@/components/common/support/team-chat";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  LockKeyhole,
  MessageSquare,
  Search,
  Sparkles,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { ErrorPanel } from "@/components/ui/query-state";
import { Pill } from "@/components/ui/status-badge";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useRealtimeStatus } from "@/providers/realtime-provider";
import {
  type ChatLead,
  useChatLeads,
  usePrefetchMessages,
  useThreads,
} from "@/services/chat";
import { useTeamSummary } from "@/services/support";

export function ChatWorkspace({
  threadId,
  base = "/company/chat",
}: {
  threadId?: string;
  /** Route prefix of the conversation pages (company portal or member area). */
  base?: string;
}) {
  const threads = useThreads();
  const company = base === "/company/chat";
  const leads = useChatLeads(company);
  const [unlocking, setUnlocking] = useState<ChatLead | null>(null);
  const prefetchMessages = usePrefetchMessages();
  const realtime = useRealtimeStatus();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"all" | "unread">("all");

  const summary = useTeamSummary();
  const team = summary.data?.thread;
  const teamUnread = team?.unread ?? 0;
  const total = threads.items.length + (team ? 1 : 0);
  const showTeam =
    team &&
    (tab === "all" || teamUnread > 0) &&
    "team broadcasting".includes(query.trim().toLowerCase());
  const unreadTotal =
    teamUnread +
    useMemo(
      () => threads.items.reduce((sum, t) => sum + t.unread, 0),
      [threads.items],
    );
  const unreadThreads =
    Number(teamUnread > 0) +
    useMemo(
      () => threads.items.filter((t) => t.unread > 0).length,
      [threads.items],
    );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads.items.filter((t) => {
      if (tab === "unread" && t.unread === 0) return false;
      if (!q) return true;
      return (
        peerName(t).toLowerCase().includes(q) ||
        (t.listing?.title ?? "").toLowerCase().includes(q)
      );
    });
  }, [threads.items, query, tab]);

  return (
    <div className="flex h-full min-h-0 bg-card">
      <aside
        className={cn(
          "flex w-full min-h-0 flex-col border-r border-border bg-card lg:w-80 xl:w-[21rem] lg:shrink-0",
          threadId && "hidden lg:flex",
        )}
      >
        <div className="space-y-3 border-b border-border p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl font-bold tracking-tight">
                Messages
              </h1>
              {unreadTotal > 0 && <Pill tone="brand">{unreadTotal} new</Pill>}
            </div>
            {realtime === "disconnected" && (
              <span
                className="text-[11px] font-medium text-amber-700 dark:text-amber-300"
                role="status"
              >
                Reconnecting…
              </span>
            )}
          </div>
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people or listings…"
            aria-label="Search conversations"
            inputSize="sm"
            icon={<Search className="h-3.5 w-3.5" aria-hidden />}
          />
          <div
            className="flex gap-1.5"
            role="group"
            aria-label="Filter threads"
          >
            <button
              type="button"
              onClick={() => setTab("all")}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                tab === "all"
                  ? "bg-foreground text-background"
                  : "bg-surface-raised text-muted-foreground hover:text-foreground",
              )}
            >
              All ({total})
            </button>
            <button
              type="button"
              onClick={() => setTab("unread")}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                tab === "unread"
                  ? "bg-foreground text-background"
                  : "bg-surface-raised text-muted-foreground hover:text-foreground",
              )}
            >
              Unread ({unreadThreads})
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {summary.isError && (
            <ErrorPanel
              error={summary.error}
              onRetry={() => summary.refetch()}
            />
          )}
          {team && showTeam && (
            <Link
              href={`${base}/team` as Route}
              aria-current={threadId === "team" ? "page" : undefined}
              className={cn(
                "mx-2 mt-2 flex items-center gap-3 rounded-xl border p-3 transition-colors",
                threadId === "team"
                  ? "border-brand/30 bg-brand/10"
                  : "border-border bg-surface-raised/40 hover:bg-hover",
              )}
            >
              <TeamAvatar />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <TeamIdentity />
                <p className="truncate text-xs text-muted-foreground">
                  {team.preview}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 text-[11px] text-muted-foreground">
                {formatRelative(team.lastMessageAt)}
                {teamUnread > 0 && (
                  <span className="rounded-full bg-brand px-1.5 font-bold text-brand-foreground">
                    {teamUnread}
                  </span>
                )}
              </div>
            </Link>
          )}
          {threads.isLoading ? (
            <ChatListSkeleton rows={5} />
          ) : threads.error ? (
            <div className="p-3">
              <ErrorPanel
                error={threads.error}
                onRetry={() => threads.refetch()}
              />
            </div>
          ) : filtered.length === 0 && !showTeam && !summary.isPending ? (
            <EmptyState
              compact
              illustration="messages"
              title={
                query || tab === "unread"
                  ? "No matching conversations"
                  : "No conversations yet"
              }
              description={
                query || tab === "unread"
                  ? undefined
                  : company
                    ? "Message a shortlisted applicant to start a conversation."
                    : "Companies start the chat. You can reply once they message you."
              }
            />
          ) : (
            <ul className="space-y-1 p-2">
              {filtered.map((thread) => (
                <li key={thread.id}>
                  <Link
                    href={`${base}/${thread.id}` as Route}
                    onMouseEnter={() => prefetchMessages(thread.id)}
                    onFocus={() => prefetchMessages(thread.id)}
                    aria-current={thread.id === threadId ? "page" : undefined}
                    className={cn(
                      "flex gap-3 rounded-xl border border-transparent px-3 py-3.5 transition-colors hover:bg-hover",
                      thread.id === threadId && "border-brand/20 bg-brand/10",
                    )}
                  >
                    {company ? (
                      thread.talent.photo?.url ? (
                        <MediaPreview
                          media={thread.talent.photo}
                          variant="w320"
                          className="h-10 w-10 shrink-0 rounded-full"
                        />
                      ) : (
                        <NameAvatar name={peerName(thread)} size="sm" />
                      )
                    ) : (
                      <NameAvatar name={peerName(thread)} size="sm" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p
                          className={cn(
                            "truncate text-sm",
                            thread.unread > 0
                              ? "font-semibold text-foreground"
                              : "font-medium text-foreground",
                          )}
                        >
                          {peerName(thread)}
                        </p>
                        <span className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground">
                          {formatRelative(
                            thread.lastMessageAt ?? thread.unlockedAt,
                          )}
                        </span>
                      </div>
                      {thread.listing?.title && (
                        <p className="truncate text-[11px] font-medium text-muted-foreground">
                          {thread.listing.title}
                        </p>
                      )}
                      <p
                        className={cn(
                          "truncate text-xs",
                          thread.unread > 0
                            ? "font-medium text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {thread.lastMessagePreview ?? "No messages yet"}
                      </p>
                    </div>
                    {thread.unread > 0 && (
                      <span className="self-center rounded-full bg-brand px-1.5 text-[11px] font-semibold leading-4 text-brand-foreground tabular-nums">
                        {thread.unread}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {company &&
            (leads.data?.length ?? 0) > 0 &&
            !query &&
            tab === "all" && (
              <div className="border-t border-border">
                <p className="bg-surface-raised/70 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Ready to unlock ({leads.data?.length})
                </p>
                <ul
                  aria-label="Shortlisted talent without a conversation"
                  className="divide-y divide-border/70"
                >
                  {leads.data?.map((lead) => (
                    <li key={lead.applicationId}>
                      <button
                        type="button"
                        onClick={() => setUnlocking(lead)}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {lead.photo?.url ? (
                          <MediaPreview
                            media={lead.photo}
                            variant="w320"
                            className="h-9 w-9 shrink-0 rounded-full"
                          />
                        ) : (
                          <NameAvatar name={lead.name} size="sm" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {lead.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {lead.listing.title}
                          </p>
                        </div>
                        <Pill tone="brand" className="shrink-0">
                          Unlock · {lead.cost} cr
                        </Pill>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

          {threads.hasNextPage && (
            <div className="flex justify-center border-t border-border p-2">
              <Button
                size="sm"
                variant="ghost"
                loading={threads.isFetchingNextPage}
                onClick={() => threads.fetchNextPage()}
              >
                Load more
              </Button>
            </div>
          )}
        </div>

        {unlocking && (
          <UnlockChatDialog
            open
            onOpenChange={(open) => !open && setUnlocking(null)}
            listingId={unlocking.listing.id}
            talentId={unlocking.talentId}
            talentName={unlocking.name}
          />
        )}
      </aside>

      <section
        className={cn(
          "min-h-0 min-w-0 flex-1 bg-background",
          !threadId && "hidden lg:flex lg:items-center lg:justify-center",
        )}
      >
        {threadId === "team" ? (
          summary.isPending ? (
            <p className="p-4 text-sm">Loading conversation…</p>
          ) : summary.isError ? (
            <ErrorPanel
              error={summary.error}
              onRetry={() => summary.refetch()}
            />
          ) : (
            <TeamThread id={team?.id} base={base} />
          )
        ) : threadId ? (
          <Conversation key={threadId} threadId={threadId} base={base} />
        ) : (
          <div className="mx-auto max-w-md space-y-4 p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card">
              <MessageSquare className="h-5 w-5 text-brand" aria-hidden />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-foreground">
                Select a conversation
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {company
                  ? "Pick an active chat on the left or unlock a shortlisted applicant to begin messaging."
                  : "Pick a conversation on the left to view messages and confirm agreed terms."}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-left">
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Active threads
                </p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums">
                  {total}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Unread messages
                </p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums text-brand">
                  {unreadTotal}
                </p>
              </div>
            </div>
            {company && (
              <div className="flex items-start gap-2 rounded-xl border border-border bg-card p-3 text-left text-xs text-muted-foreground">
                <Sparkles
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand"
                  aria-hidden
                />
                <span>
                  <strong className="text-foreground">
                    Auto-refund protection:
                  </strong>{" "}
                  if a talent does not reply in time, your unlock credit is
                  automatically refunded.
                </span>
              </div>
            )}
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
              <LockKeyhole className="h-3 w-3" aria-hidden />
              Contact details stay masked until agreed terms are confirmed.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
