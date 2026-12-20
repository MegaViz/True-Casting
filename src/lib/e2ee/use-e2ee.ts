"use client";

/**
 * React glue for E2EE on the web: bootstraps this browser's device when the
 * `e2eeChat` flag is on, routes the E2EE socket events to the engine, and
 * decrypts messages for display.
 */
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { keys } from "@/lib/api/keys";
import type { ChatMessage, ChatThread } from "@/lib/api/types";
import { getSocket, setSocketE2eeDevice } from "@/lib/realtime/socket";
import { useMe } from "@/services/account";

let webModulePromise: Promise<typeof import("./web")> | null = null;
export function loadWebE2ee() {
  webModulePromise ??= import("./web");
  return webModulePromise;
}

let started: Promise<boolean> | null = null;

/** Starts the device once per tab; true when E2EE is usable here. */
export function ensureE2ee(memberId: string): Promise<boolean> {
  started ??= loadWebE2ee()
    .then(({ webE2ee }) =>
      webE2ee()
        .start(memberId)
        .then(() => {
          setSocketE2eeDevice(webE2ee().clientDeviceId);
          // The device room is joined at handshake: reconnect once with the device id.
          const socket = getSocket();
          if (socket?.connected) socket.disconnect().connect();
          return true;
        }),
    )
    .catch(() => {
      started = null;
      return false;
    });
  return started;
}

export function useE2eeEnabled(): boolean {
  const me = useMe();
  return Boolean(me.data?.featureFlags?.e2eeChat && me.data.user?.id);
}

/** Attaches E2EE socket listeners and starts the local device; returns cleanup. */
export function startE2eeBootstrap(
  memberId: string,
  queryClient: QueryClient,
): () => void {
  let cancelled = false;
  const socket = getSocket();
  const onHandshake = (payload: { threadId?: string }) => {
    void loadWebE2ee().then(({ webE2ee }) =>
      webE2ee()
        .sync()
        .then(() => {
          if (payload?.threadId)
            void queryClient.invalidateQueries({
              queryKey: keys.chat.messages(payload.threadId),
            });
        }),
    );
  };
  const onDevicesChanged = (payload: { threadId?: string }) => {
    if (payload?.threadId)
      void loadWebE2ee().then(({ webE2ee }) =>
        webE2ee()
          .reconcile(payload.threadId as string)
          .catch(() => undefined),
      );
  };
  const onLow = () =>
    void loadWebE2ee().then(({ webE2ee }) =>
      webE2ee()
        .refill()
        .catch(() => undefined),
    );
  void ensureE2ee(memberId).then((ok) => {
    if (ok && !cancelled)
      void loadWebE2ee().then(({ webE2ee }) =>
        webE2ee()
          .sync()
          .catch(() => undefined),
      );
  });
  socket?.on("e2ee.handshake", onHandshake);
  socket?.on("e2ee.devices.changed", onDevicesChanged);
  socket?.on("e2ee.keypackages.low", onLow);
  return () => {
    cancelled = true;
    socket?.off("e2ee.handshake", onHandshake);
    socket?.off("e2ee.devices.changed", onDevicesChanged);
    socket?.off("e2ee.keypackages.low", onLow);
  };
}

/** Mounted once with the realtime provider. */
export function useE2eeBootstrap(): void {
  const me = useMe();
  const queryClient = useQueryClient();
  const memberId = me.data?.user?.id;
  const enabled = Boolean(me.data?.featureFlags?.e2eeChat && memberId);

  useEffect(() => {
    if (!enabled || !memberId) return;
    return startE2eeBootstrap(memberId, queryClient);
  }, [enabled, memberId, queryClient]);
}

/**
 * Plaintext for encrypted messages (id → text, or null when this device
 * cannot read it); starts the thread's encryption when the server allows.
 */
export function useDecrypted(
  thread: ChatThread | undefined,
  messages: ChatMessage[],
): Map<string, string | null> {
  const enabled = useE2eeEnabled();
  const me = useMe();
  const memberId = me.data?.user?.id;
  const [texts, setTexts] = useState(() => new Map<string, string | null>());
  const pending = useMemo(
    () => messages.filter((m) => m.encrypted && !texts.has(m.id)),
    [messages, texts],
  );

  // Q-X1 (c): encryption starts once contacts are revealed; the server decides via canStart.
  useEffect(() => {
    if (
      !enabled ||
      !memberId ||
      !thread ||
      thread.encryption !== "NONE" ||
      !thread.contactsRevealed ||
      thread.status !== "OPEN"
    )
      return;
    void ensureE2ee(memberId).then(async (ok) => {
      if (!ok) return false;
      const { webE2ee } = await loadWebE2ee();
      return webE2ee()
        .startThread(thread.id)
        .catch(() => false);
    });
  }, [enabled, memberId, thread]);

  useEffect(() => {
    if (!enabled || !memberId || pending.length === 0) return;
    let cancelled = false;
    void ensureE2ee(memberId).then(async (ok) => {
      const next = new Map<string, string | null>();
      if (ok) {
        const { webE2ee } = await loadWebE2ee();
        for (const message of pending)
          next.set(
            message.id,
            await webE2ee()
              .decrypt(message)
              .catch(() => null),
          );
      } else {
        for (const message of pending) next.set(message.id, null);
      }
      if (!cancelled) setTexts((current) => new Map([...current, ...next]));
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, memberId, pending]);

  return texts;
}
