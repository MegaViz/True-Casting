"use client";

/**
 * One conversation: history (scroll up for older), realtime messages, send
 * over the socket with a REST fallback (idempotent by clientMsgId), typing
 * indicator, read receipts, refund notice, agreed terms, report and block.
 */
import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { AgreedTermsPanel } from "@/components/company/chat/agreed-terms-panel";
import { MessageText } from "@/components/company/chat/message-text";
import { useRealtimeStatus } from "@/components/realtime/realtime-provider";
import { ReportDialog } from "@/components/shared/report-dialog";
import {
  ChatConversationSkeleton,
  ChatMessagesSkeleton,
} from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowLeft,
  CalendarIcon,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  FileText,
  MoreVertical,
  Plus,
  Send,
  ShieldCheck,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { ErrorPanel } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import {
  appendMessage,
  flattenMessages,
  type MessagesPage,
  useMarkRead,
  useMessages,
  useSendMessage,
  useSharePostLink,
  useThread,
} from "@/lib/api/chat";
import { api, seg } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { keys } from "@/lib/api/keys";
import { useBlockMember } from "@/lib/api/safety";
import type { ChatMessage, ChatThread, ReceiptState } from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import { useDecrypted } from "@/lib/e2ee/use-e2ee";
import { formatDate, formatDateTime, formatTime, todayIst } from "@/lib/format";
import { receiptState } from "@/lib/realtime/receipts";
import { emitWithAck, getSocket } from "@/lib/realtime/socket";
import { cn } from "@/lib/utils";

const MAX_LENGTH = 2000;

interface Outgoing {
  clientMsgId: string;
  text: string;
  state: "sending" | "failed";
  error?: string;
  createdAt: string;
}

/** The other side of a thread from the viewer's point of view. */
export function peerName(t: ChatThread): string {
  return t.role === "TALENT" ? t.company.name : t.talent.displayName;
}

export function Conversation({
  threadId,
  base = "/company/chat",
}: {
  threadId: string;
  base?: string;
}) {
  const id = useId();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const realtime = useRealtimeStatus();
  const thread = useThread(threadId);
  const messages = useMessages(threadId);
  const sendRest = useSendMessage(threadId);
  const sharePostLink = useSharePostLink(threadId);
  const markRead = useMarkRead(threadId);
  const block = useBlockMember();
  const [text, setText] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [showPostLinkInput, setShowPostLinkInput] = useState(false);
  const [showTermsDrawer, setShowTermsDrawer] = useState(false);
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const [typing, setTyping] = useState(false);
  const [peerOnline, setPeerOnline] = useState(false);
  const [reporting, setReporting] = useState<{
    type: "THREAD" | "MESSAGE";
    id: string;
  } | null>(null);
  const [blocking, setBlocking] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastTypingSent = useRef(0);
  const lastRead = useRef(0);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const raw = useMemo(() => flattenMessages(messages.data), [messages.data]);
  const decrypted = useDecrypted(thread.data, raw);
  // Encrypted rows show this device's plaintext (or a notice when it cannot read them).
  const list = useMemo(
    () =>
      raw.map((m) =>
        m.encrypted ? { ...m, text: decrypted.get(m.id) ?? "" } : m,
      ),
    [raw, decrypted],
  );
  const encrypted = thread.data?.encryption === "MLS";
  const lastId = list.length ? Number(list[list.length - 1].id) : 0;
  const lastIdRef = useRef(lastId);
  useEffect(() => {
    lastIdRef.current = lastId;
  }, [lastId]);
  const peerMemberId = list.find(
    (m) => m.senderMemberId && m.senderMemberId !== user?.id,
  )?.senderMemberId;

  const addMessage = useCallback(
    (message: ChatMessage) => {
      queryClient.setQueryData<InfiniteData<MessagesPage, number | undefined>>(
        keys.chat.messages(threadId),
        (data) => appendMessage(data, message),
      );
    },
    [queryClient, threadId],
  );

  // Join the thread room; on every (re)connect rejoin and fetch what we missed.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const queryPresence = async () => {
      const ack = await emitWithAck<never>("presence.query", { threadId });
      setPeerOnline(ack.ok && Array.isArray(ack.peers) && ack.peers.length > 0);
    };
    const join = async () => {
      await emitWithAck("thread.join", { threadId });
      void queryPresence();
      const after = lastIdRef.current;
      if (after > 0) {
        const missed = await api
          .get<MessagesPage>(`/chat/threads/${seg(threadId)}/messages`, {
            query: { after, limit: 100 },
          })
          .catch(() => null);
        for (const message of missed?.items ?? []) addMessage(message);
      }
    };
    const onTyping = (payload: { threadId: string; memberId: string }) => {
      if (payload.threadId !== threadId || payload.memberId === user?.id)
        return;
      setTyping(true);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(false), 3500);
    };
    const onPresence = (payload: { threadId: string; memberId: string }) => {
      if (payload.threadId === threadId && payload.memberId !== user?.id)
        void queryPresence();
    };
    // A crashed peer drops out of presence after 60 s without an event: re-check.
    const presenceTimer = setInterval(() => {
      if (socket.connected) void queryPresence();
    }, 60_000);
    if (socket.connected) join();
    socket.on("connect", join);
    socket.on("typing", onTyping);
    socket.on("presence.updated", onPresence);
    return () => {
      clearInterval(presenceTimer);
      socket.off("connect", join);
      socket.off("typing", onTyping);
      socket.off("presence.updated", onPresence);
      emitWithAck("thread.leave", { threadId });
      setPeerOnline(false);
    };
  }, [threadId, user?.id, addMessage]);

  // Keep the newest message in view when it arrives.
  // biome-ignore lint/correctness/useExhaustiveDependencies: list.length is the trigger: re-run when a message arrives
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const nearBottom =
      node.scrollHeight - node.scrollTop - node.clientHeight < 160;
    if (nearBottom || outgoing.length > 0) node.scrollTop = node.scrollHeight;
  }, [list.length, outgoing.length]);

  // Read receipt for the newest message from the other side.
  useEffect(() => {
    const latest = list[list.length - 1];
    if (!latest || latest.senderMemberId === user?.id) return;
    const latestId = Number(latest.id);
    if (latestId <= lastRead.current) return;
    lastRead.current = latestId;
    if (getSocket()?.connected)
      emitWithAck("read", { threadId, lastReadMessageId: latestId }).then(
        (ack) => {
          if (!ack.ok) markRead.mutate(latestId);
        },
      );
    else markRead.mutate(latestId);
  }, [list, user?.id, threadId, markRead]);

  /** Encrypted threads send MLS ciphertext; one retry after syncing on an epoch change. */
  const payloadFor = async (item: Outgoing, retry = false) => {
    if (!encrypted) return { clientMsgId: item.clientMsgId, text: item.text };
    const { webE2ee } = await import("@/lib/e2ee/web");
    const engine = webE2ee();
    if (retry) await engine.sync();
    const out = await engine.encrypt(threadId, item.text, item.clientMsgId);
    return {
      clientMsgId: item.clientMsgId,
      ciphertext: out.ciphertext,
      epoch: out.epoch,
      deviceId: out.deviceId,
    };
  };

  const deliver = async (item: Outgoing, retry = false): Promise<void> => {
    let payload: Awaited<ReturnType<typeof payloadFor>>;
    try {
      payload = await payloadFor(item, retry);
    } catch (error) {
      setOutgoing((current) =>
        current.map((o) =>
          o.clientMsgId === item.clientMsgId
            ? { ...o, state: "failed", error: errorMessage(error) }
            : o,
        ),
      );
      return;
    }
    const ack =
      realtime === "connected"
        ? await emitWithAck<never>("message.send", { threadId, ...payload })
        : null;
    if (
      !retry &&
      encrypted &&
      ack &&
      !ack.ok &&
      ack.error?.code === "E2EE_EPOCH_CONFLICT"
    )
      return deliver(item, true);
    try {
      if (ack?.ok && ack.message) {
        addMessage(ack.message as ChatMessage);
      } else if (
        ack &&
        !ack.ok &&
        ack.error &&
        !["OFFLINE", "TIMEOUT"].includes(ack.error.code)
      ) {
        throw new ApiError(400, ack.error);
      } else {
        await sendRest.mutateAsync(payload);
      }
      setOutgoing((current) =>
        current.filter((o) => o.clientMsgId !== item.clientMsgId),
      );
      queryClient.invalidateQueries({ queryKey: keys.chat.threads });
    } catch (error) {
      setOutgoing((current) =>
        current.map((o) =>
          o.clientMsgId === item.clientMsgId
            ? { ...o, state: "failed", error: errorMessage(error) }
            : o,
        ),
      );
    }
  };

  const send = () => {
    const body = text.trim();
    if (!body || body.length > MAX_LENGTH) return;
    const item: Outgoing = {
      clientMsgId: crypto.randomUUID(),
      text: body,
      state: "sending",
      createdAt: new Date().toISOString(),
    };
    setOutgoing((current) => [...current, item]);
    setText("");
    deliver(item);
  };

  if (thread.isLoading) return <ChatConversationSkeleton />;
  if (thread.error || !thread.data)
    return (
      <div className="p-4">
        <ErrorPanel error={thread.error} onRetry={() => thread.refetch()} />
      </div>
    );
  const t = thread.data;
  const asTalent = t.role === "TALENT";
  const peer = peerName(t);
  const refundDue = t.refund?.status === "PENDING" && t.refund.dueAt;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="flex items-center gap-2.5 border-b border-border bg-card px-5 py-4">
        <Link
          href={base as Route}
          className="rounded-md p-1 hover:bg-hover lg:hidden"
          aria-label="Back to conversations"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        {!asTalent && t.talent.photo?.url ? (
          <MediaPreview
            media={t.talent.photo}
            variant="w320"
            className="h-9 w-9 shrink-0 rounded-full"
          />
        ) : (
          <NameAvatar name={peer} size="sm" />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-display text-sm font-semibold text-foreground">
              {peer}
            </p>
            {(typing || peerOnline) && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {typing ? "typing…" : "online"}
              </span>
            )}
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {t.listing ? (
              <Link
                className="hover:text-foreground hover:underline"
                href={
                  (asTalent
                    ? `/home/listing/${t.listing.id}`
                    : `/company/listings/${t.listing.id}`) as Route
                }
              >
                {t.listing.title}
              </Link>
            ) : (
              "Listing unavailable"
            )}
          </p>
        </div>
        {t.status !== "OPEN" && <StatusBadge status={t.status} />}
        {t.contactsRevealed && <Pill tone="success">Contacts shared</Pill>}
        {encrypted && (
          <span
            title={
              t.encryptedSince
                ? `Messages before ${new Date(t.encryptedSince).toLocaleString()} are not end-to-end encrypted.`
                : undefined
            }
          >
            <Pill tone="success">E2E encrypted</Pill>
          </span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Conversation actions"
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setShowTermsDrawer(true)}>
              Agreed terms
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => setReporting({ type: "THREAD", id: t.id })}
            >
              Report conversation
            </DropdownMenuItem>
            {peerMemberId && (
              <DropdownMenuItem onSelect={() => setBlocking(true)}>
                Block {peer}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="flex items-center gap-2 border-b border-border bg-surface-raised/50 px-5 py-2 text-xs text-muted-foreground">
        <ShieldCheck
          className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
          aria-hidden
        />
        <span>
          Conversations are protected. Keep payments and agreements on True
          Casting.
        </span>
      </div>

      {refundDue && !asTalent && (
        <p className="flex items-center gap-2 border-b border-border bg-surface-raised/60 px-3.5 py-1.5 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden />
          <span>
            Credit auto-refunds if {peer} does not reply by{" "}
            <strong className="font-medium text-foreground">
              {formatDateTime(t.refund?.dueAt)}
            </strong>
            .
          </span>
        </p>
      )}
      {t.refund?.status === "REFUNDED" && !asTalent && (
        <p className="flex items-center gap-2 border-b border-border bg-surface-raised/60 px-3.5 py-1.5 text-xs text-muted-foreground">
          <Clock
            className="h-3.5 w-3.5 shrink-0 text-emerald-600"
            aria-hidden
          />
          <span>No reply in time: your credit was refunded.</span>
        </p>
      )}

      <div className="grid min-h-0 flex-1 2xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div
          ref={scrollRef}
          className="min-h-0 min-w-0 space-y-3 overflow-y-auto bg-surface-raised/30 p-4 sm:p-6"
          role="log"
          aria-live="polite"
          aria-label="Messages"
        >
          {messages.hasNextPage && (
            <div className="flex justify-center">
              <Button
                size="sm"
                variant="ghost"
                loading={messages.isFetchingNextPage}
                onClick={() => messages.fetchNextPage()}
              >
                Load earlier messages
              </Button>
            </div>
          )}
          {messages.isLoading && <ChatMessagesSkeleton />}
          {!messages.isLoading &&
            list.length === 0 &&
            outgoing.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {asTalent
                  ? `Waiting for ${peer} to start the chat. You can reply once they message you.`
                  : `Say hello. ${peer} can reply once you send the first message.`}
              </p>
            )}
          {list.map((message, idx) => {
            const msgDay = message.createdAt.slice(0, 10);
            const prevDay =
              idx > 0 ? list[idx - 1]?.createdAt.slice(0, 10) : null;
            const today = todayIst();
            const yest = todayIst(new Date(Date.now() - 86_400_000));
            const dayLabel =
              msgDay === today
                ? "TODAY"
                : msgDay === yest
                  ? "YESTERDAY"
                  : formatDate(message.createdAt).toUpperCase();
            return (
              <div key={message.id} className="space-y-2.5">
                {msgDay !== prevDay && (
                  <div className="flex items-center gap-3 py-1">
                    <span className="h-px flex-1 bg-border/70" />
                    <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-muted-foreground">
                      {dayLabel}
                    </span>
                    <span className="h-px flex-1 bg-border/70" />
                  </div>
                )}
                <MessageBubble
                  message={message}
                  mine={message.senderMemberId === user?.id}
                  receipt={
                    message.senderMemberId === user?.id
                      ? receiptState(message.id, t.peerReceipt)
                      : null
                  }
                  onReport={() =>
                    setReporting({ type: "MESSAGE", id: message.id })
                  }
                />
              </div>
            );
          })}
          {outgoing.map((item) => (
            <div key={item.clientMsgId} className="flex justify-end">
              <div
                className={cn(
                  "max-w-[80%] rounded-lg px-3 py-2 text-sm",
                  item.state === "failed"
                    ? "border border-destructive/50 bg-destructive/5"
                    : "bg-brand/80 text-brand-foreground",
                )}
              >
                <MessageText text={item.text} />
                <p className="mt-1 text-right text-[11px] opacity-80">
                  {item.state === "sending" ? (
                    "Sending…"
                  ) : (
                    <>
                      Not sent{item.error ? `: ${item.error}` : ""}.{" "}
                      <button
                        type="button"
                        className="underline"
                        onClick={() => {
                          setOutgoing((current) =>
                            current.map((o) =>
                              o.clientMsgId === item.clientMsgId
                                ? { ...o, state: "sending", error: undefined }
                                : o,
                            ),
                          );
                          deliver({ ...item, state: "sending" });
                        }}
                      >
                        Retry
                      </button>
                    </>
                  )}
                </p>
              </div>
            </div>
          ))}
        </div>
        <aside className="hidden min-h-0 overflow-y-auto border-l border-border bg-card p-5 2xl:block">
          <AgreedTermsPanel
            threadId={t.id}
            canPropose={t.status === "OPEN" && !asTalent}
            viewer={asTalent ? "TALENT" : "COMPANY"}
          />
        </aside>
      </div>

      <form
        className="border-t border-border bg-card p-3"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        {t.status !== "OPEN" ? (
          <p className="text-sm text-muted-foreground">
            This conversation is closed.
          </p>
        ) : !t.canSend ? (
          <p className="text-sm text-muted-foreground">
            You cannot send messages in this conversation right now.
          </p>
        ) : (
          <div className="space-y-2">
            {showPostLinkInput && asTalent && (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-raised/60 p-2">
                <Input
                  type="url"
                  value={postUrl}
                  onChange={(e) => setPostUrl(e.target.value)}
                  placeholder="https://instagram.com/reel/..."
                  className="h-8 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  loading={sharePostLink.isPending}
                  disabled={!postUrl.trim()}
                  onClick={async () => {
                    await sharePostLink.mutateAsync(postUrl.trim());
                    setPostUrl("");
                    setShowPostLinkInput(false);
                  }}
                >
                  Share
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowPostLinkInput(false)}
                >
                  Cancel
                </Button>
              </div>
            )}

            <div className="flex items-end gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="More message actions"
                    className="mb-5 shrink-0 rounded-full"
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-56">
                  {asTalent ? (
                    <>
                      <DropdownMenuItem
                        onSelect={() => setShowPostLinkInput(true)}
                      >
                        <span className="flex items-center gap-2">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Share published post link
                        </span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          setText((prev) =>
                            `${prev ? `${prev} ` : ""}Here are my available dates for this campaign: `.trimStart(),
                          )
                        }
                      >
                        <span className="flex items-center gap-2">
                          <CalendarIcon className="h-3.5 w-3.5" />
                          Share availability
                        </span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => setShowTermsDrawer(true)}
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="h-3.5 w-3.5" />
                          View agreed terms
                        </span>
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <>
                      <DropdownMenuItem
                        onSelect={() => setShowTermsDrawer(true)}
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="h-3.5 w-3.5" />
                          Propose agreed terms
                        </span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          setText(
                            (prev) =>
                              `${prev ? `${prev} ` : ""}Could you confirm your available dates for the campaign?`,
                          )
                        }
                      >
                        <span className="flex items-center gap-2">
                          <CalendarIcon className="h-3.5 w-3.5" />
                          Ask about availability
                        </span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          setText(
                            (prev) =>
                              `${prev ? `${prev} ` : ""}Please share a sample reel or recent campaign link if available.`,
                          )
                        }
                      >
                        <span className="flex items-center gap-2">
                          <ExternalLink className="h-3.5 w-3.5" />
                          Request sample reel
                        </span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              <div className="min-w-0 flex-1">
                <label htmlFor={`${id}-msg`} className="sr-only">
                  Message
                </label>
                <Textarea
                  id={`${id}-msg`}
                  rows={2}
                  className="min-h-12 max-h-36 resize-none rounded-2xl bg-surface-raised/50"
                  value={text}
                  maxLength={MAX_LENGTH}
                  placeholder={
                    asTalent
                      ? "Write a reply…"
                      : "Write a message. Phone numbers and emails are hidden automatically."
                  }
                  onChange={(event) => {
                    setText(event.target.value);
                    const now = Date.now();
                    if (
                      now - lastTypingSent.current > 3000 &&
                      realtime === "connected"
                    ) {
                      lastTypingSent.current = now;
                      emitWithAck("typing", { threadId });
                    }
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      send();
                    }
                  }}
                />
                <p className="mt-1 text-right text-[11px] text-muted-foreground">
                  {text.length}/{MAX_LENGTH}
                  {realtime !== "connected" &&
                    " · offline, messages send when you reconnect"}
                </p>
              </div>
              <Button
                type="submit"
                size="icon"
                aria-label="Send"
                className="mb-5 shrink-0 rounded-full"
                disabled={!text.trim()}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </form>

      {showTermsDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs 2xl:hidden">
          <div className="h-full w-full max-w-sm overflow-y-auto border-l border-border bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">
                Agreed terms
              </h3>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowTermsDrawer(false)}
              >
                Close
              </Button>
            </div>
            <AgreedTermsPanel
              threadId={t.id}
              canPropose={t.status === "OPEN" && !asTalent}
              viewer={asTalent ? "TALENT" : "COMPANY"}
            />
          </div>
        </div>
      )}

      {reporting && (
        <ReportDialog
          open
          onOpenChange={(open) => !open && setReporting(null)}
          targetType={reporting.type}
          targetId={reporting.id}
          evidence={
            encrypted
              ? list
                  .filter(
                    (m) =>
                      m.encrypted &&
                      m.text &&
                      (reporting.type === "THREAD" || m.id === reporting.id),
                  )
                  .slice(-20)
                  .map((m) => ({ messageId: m.id, text: m.text }))
              : undefined
          }
          subject={
            reporting.type === "THREAD" ? "this conversation" : "this message"
          }
        />
      )}
      <ConfirmDialog
        open={blocking}
        onOpenChange={setBlocking}
        title={`Block ${peer}?`}
        description="The conversation is closed and they are hidden from you everywhere."
        confirmLabel="Block"
        destructive
        loading={block.isPending}
        onConfirm={async () => {
          if (peerMemberId) await block.mutateAsync(peerMemberId);
          setBlocking(false);
          thread.refetch();
        }}
      />
    </div>
  );
}

const RECEIPT_LABEL: Record<ReceiptState, string> = {
  sent: "Sent",
  delivered: "Delivered",
  read: "Read",
};

function ReceiptTick({ state }: { state: ReceiptState }) {
  const Icon = state === "sent" ? Check : CheckCheck;
  return (
    <span title={RECEIPT_LABEL[state]} className="inline-flex">
      <Icon
        className={cn("h-3 w-3", state === "read" && "text-sky-300")}
        aria-hidden
      />
      <span className="sr-only">{RECEIPT_LABEL[state]}</span>
    </span>
  );
}

function MessageBubble({
  message,
  mine,
  receipt,
  onReport,
}: {
  message: ChatMessage;
  mine: boolean;
  receipt: ReceiptState | null;
  onReport: () => void;
}) {
  if (message.kind === "SYSTEM" || message.kind === "AGREED_TERMS") {
    return (
      <p className="mx-auto max-w-md rounded-md bg-muted px-3 py-1.5 text-center text-xs text-muted-foreground">
        {message.text ||
          (message.kind === "AGREED_TERMS" ? "Agreed terms updated" : "")}
        <span className="ml-1 opacity-70">{formatTime(message.createdAt)}</span>
      </p>
    );
  }
  const url =
    message.kind === "POST_LINK" && typeof message.meta?.url === "string"
      ? message.meta.url
      : null;
  let host = "";
  try {
    host = url ? new URL(url).hostname : "";
  } catch {
    host = "";
  }
  return (
    <div className={cn("group flex", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm [overflow-wrap:anywhere] sm:max-w-[75%]",
          mine
            ? "rounded-br-sm bg-foreground text-background"
            : "rounded-bl-sm border border-border bg-card text-foreground",
        )}
      >
        {message.removed ? (
          <em className="opacity-70">
            This message was removed by moderation.
          </em>
        ) : url ? (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="flex items-center gap-2 underline-offset-2 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              Published post on <span className="font-medium">{host}</span>
            </span>
          </a>
        ) : message.encrypted && !message.text ? (
          <em className="opacity-70">
            This message could not be decrypted on this device.
          </em>
        ) : (
          <MessageText text={message.text} />
        )}
        <div className="mt-1 flex items-center justify-end gap-2 text-[11px] opacity-75">
          {message.masked && <span>contact details hidden</span>}
          <span>{formatTime(message.createdAt)}</span>
          {receipt && <ReceiptTick state={receipt} />}
          {!mine && !message.removed && (
            <button
              type="button"
              onClick={onReport}
              className="hidden underline group-hover:inline focus:inline"
            >
              Report
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
