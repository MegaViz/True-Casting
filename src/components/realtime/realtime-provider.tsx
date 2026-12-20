"use client";

/**
 * Connects the signed-in tab to the API socket and maps server events onto
 * the TanStack Query cache (REST stays the source of truth: events either
 * patch a cached list or invalidate it).
 */
import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { useMe } from "@/lib/api/account";
import {
  appendMessage,
  type MessagesPage,
  patchThreadsOnMessage,
  patchThreadsOnThreadUpdate,
  patchThreadsOnUnread,
} from "@/lib/api/chat";
import { keys } from "@/lib/api/keys";
import { type PortalArea, webPathForDeepLink } from "@/lib/api/notifications";
import { supportKeys } from "@/lib/api/support";
import type {
  AppNotification,
  ChatMessage,
  ChatReceipt,
  ChatThread,
  Page,
} from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import { receipts } from "@/lib/realtime/receipts";
import { connectSocket, disconnectSocket } from "@/lib/realtime/socket";
import { showToast } from "@/lib/shared/toast/toast-api";

type Status = "connecting" | "connected" | "disconnected" | "unavailable";

const RealtimeContext = createContext<Status>("unavailable");

export function useRealtimeStatus() {
  return useContext(RealtimeContext);
}

export function RealtimeProvider({
  children,
  area = "company",
}: {
  children: ReactNode;
  /** Portal area used to resolve notification toast deep links. */
  area?: PortalArea;
}) {
  const queryClient = useQueryClient();
  const { user, isAuthenticated, signOut } = useAuth();
  const me = useMe(isAuthenticated && area !== "admin");
  const e2eeMemberId = me.data?.user?.id;
  const e2eeEnabled =
    area !== "admin" &&
    Boolean(me.data?.featureFlags?.e2eeChat && e2eeMemberId);
  const [status, setStatus] = useState<Status>("unavailable");

  useEffect(() => {
    if (!e2eeEnabled || !e2eeMemberId) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void import("@/lib/e2ee/use-e2ee").then((mod) => {
      if (cancelled) return;
      cleanup = mod.startE2eeBootstrap(e2eeMemberId, queryClient);
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [e2eeEnabled, e2eeMemberId, queryClient]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const socket = connectSocket();
    if (!socket) {
      setStatus("unavailable");
      return;
    }
    setStatus(socket.connected ? "connected" : "connecting");

    const invalidateTimers = new Map<string, ReturnType<typeof setTimeout>>();
    const debouncedInvalidate = (
      queryKey: readonly unknown[],
      delayMs = 1_000,
    ) => {
      const id = JSON.stringify(queryKey);
      const pending = invalidateTimers.get(id);
      if (pending) clearTimeout(pending);
      invalidateTimers.set(
        id,
        setTimeout(() => {
          invalidateTimers.delete(id);
          void queryClient.invalidateQueries({ queryKey });
        }, delayMs),
      );
    };

    const seenMessageIds = new Set<string>();
    const markMessageSeen = (id: string): boolean => {
      if (seenMessageIds.has(id)) return false;
      if (seenMessageIds.size >= 200) {
        const oldest = seenMessageIds.values().next().value;
        if (oldest) seenMessageIds.delete(oldest);
      }
      seenMessageIds.add(id);
      return true;
    };

    const onConnect = () => {
      setStatus("connected");
      // Missed events while offline: resync counts and lists.
      queryClient.invalidateQueries({ queryKey: keys.notifications.unread });
      queryClient.invalidateQueries({ queryKey: keys.chat.threads });
    };
    const onDisconnect = () => setStatus("disconnected");

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("notification.new", (notification: AppNotification) => {
      queryClient.invalidateQueries({ queryKey: keys.notifications.all });
      const targetHref = notification.deepLink
        ? webPathForDeepLink(notification.deepLink, area)
        : undefined;
      showToast({
        type: "info",
        payload: notification.title,
        options: {
          description: notification.body,
          actions: targetHref
            ? [{ label: "View", href: targetHref }]
            : undefined,
        },
      });
    });
    socket.on(
      "unread.count",
      (payload: {
        notifications?: number;
        chat?: number;
        threadId?: string;
      }) => {
        if (typeof payload?.notifications === "number") {
          queryClient.setQueryData(keys.notifications.unread, {
            notifications: payload.notifications,
          });
        }
        if (typeof payload?.chat === "number") {
          if (payload.threadId) {
            let found = false;
            queryClient.setQueryData<
              InfiniteData<Page<ChatThread>, string | undefined>
            >(keys.chat.threads, (data) => {
              const res = patchThreadsOnUnread(
                data,
                payload.threadId as string,
                payload.chat as number,
              );
              found = res.found;
              return res.data;
            });
            if (!found) debouncedInvalidate(keys.chat.threads);
          } else {
            debouncedInvalidate(keys.chat.threads);
          }
        }
      },
    );
    socket.on("message.new", (message: ChatMessage) => {
      const firstSeen = markMessageSeen(message.id);
      queryClient.setQueryData<InfiniteData<MessagesPage, number | undefined>>(
        keys.chat.messages(message.threadId),
        (data) => (data ? appendMessage(data, message) : data),
      );
      if (firstSeen) {
        let found = false;
        queryClient.setQueryData<
          InfiniteData<Page<ChatThread>, string | undefined>
        >(keys.chat.threads, (data) => {
          const res = patchThreadsOnMessage(data, message, user?.id);
          found = res.found;
          return res.data;
        });
        if (!found) debouncedInvalidate(keys.chat.threads);
      }
    });
    socket.on("message.updated", (payload: { threadId?: string }) => {
      if (payload?.threadId)
        queryClient.invalidateQueries({
          queryKey: keys.chat.messages(payload.threadId),
        });
    });
    socket.on(
      "receipt.updated",
      (
        payload: ChatReceipt & { threadId: string; side: ChatThread["role"] },
      ) => {
        // Only the other side's pointers matter for my ticks.
        queryClient.setQueryData<ChatThread>(
          keys.chat.thread(payload.threadId),
          (thread) =>
            thread && thread.role !== payload.side
              ? {
                  ...thread,
                  peerReceipt: {
                    lastDeliveredMessageId: payload.lastDeliveredMessageId,
                    lastReadMessageId: payload.lastReadMessageId ?? null,
                  },
                }
              : thread,
        );
      },
    );
    socket.on(
      "thread.updated",
      (payload: {
        threadId?: string;
        lastMessageId?: string;
        lastMessageAt?: string;
        preview?: string;
      }) => {
        if (payload?.threadId && payload.lastMessageId)
          receipts.delivered(payload.threadId, payload.lastMessageId);

        if (payload?.threadId && payload.lastMessageAt) {
          const firstSeen = payload.lastMessageId
            ? markMessageSeen(payload.lastMessageId)
            : true;
          let found = false;
          queryClient.setQueryData<
            InfiniteData<Page<ChatThread>, string | undefined>
          >(keys.chat.threads, (data) => {
            const res = patchThreadsOnThreadUpdate(data, payload, firstSeen);
            found = res.found;
            return res.data;
          });
          if (!found) debouncedInvalidate(keys.chat.threads);

          const cachedThread = queryClient.getQueryData<ChatThread>(
            keys.chat.thread(payload.threadId),
          );
          if (cachedThread && !cachedThread.canSend) {
            queryClient.invalidateQueries({
              queryKey: keys.chat.thread(payload.threadId),
            });
          }
          return;
        }

        debouncedInvalidate(keys.chat.threads);
        if (payload?.threadId) {
          queryClient.invalidateQueries({
            queryKey: keys.chat.thread(payload.threadId),
          });
          queryClient.invalidateQueries({
            queryKey: keys.chat.terms(payload.threadId),
          });
        }
      },
    );
    // Support conversations: member pages and the staff inbox share the keys.
    for (const event of [
      "support.opened",
      "support.message",
      "support.updated",
    ]) {
      socket.on(event, () => {
        queryClient.invalidateQueries({ queryKey: supportKeys.all });
        queryClient.invalidateQueries({ queryKey: supportKeys.staff });
      });
    }
    socket.on("company.activity", () => {
      debouncedInvalidate(["company", "activity"], 300);
      debouncedInvalidate(["company", "dashboard"], 500);
    });
    socket.on("admin.queue", () => {
      debouncedInvalidate(keys.admin.dashboard, 500);
      debouncedInvalidate(["admin", "verifications"], 500);
      debouncedInvalidate(["admin", "reports"], 500);
    });
    socket.on("media.status", (payload: { id?: string }) => {
      if (payload?.id)
        queryClient.invalidateQueries({ queryKey: keys.media(payload.id) });
    });
    socket.on("session.revoked", () => {
      signOut().catch(() => {});
    });
    socket.on("workspace.changed", () => {
      void queryClient.invalidateQueries({ queryKey: keys.me });
      socket.once("disconnect", () => socket.connect());
    });

    return () => {
      for (const timer of invalidateTimers.values()) clearTimeout(timer);
      invalidateTimers.clear();
      receipts.reset();
      disconnectSocket();
      setStatus("unavailable");
    };
  }, [area, isAuthenticated, queryClient, signOut, user?.id]);

  return (
    <RealtimeContext.Provider value={status}>
      {children}
    </RealtimeContext.Provider>
  );
}
