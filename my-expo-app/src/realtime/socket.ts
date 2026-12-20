/**
 * One Socket.io connection per signed-in app session (docs/REALTIME.md,
 * docs/plans/PHASE_3_MOBILE.md §5.4): connected in the foreground,
 * disconnected 30 s after going to the background, resynced on reconnect.
 * Events update the TanStack Query cache; REST stays the source of truth.
 */
import { AppState, type AppStateStatus } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';

import { fetchMessagesAfter, type MessagesData, upsertMessage } from '@/api/chat';
import { refreshSession } from '@/api/client';
import { keys } from '@/api/keys';
import { queryClient } from '@/api/queryClient';
import type { AppNotification, ChatMessage, ChatThread, MeResponse, Page } from '@/api/types';
import { endSessionLocally, onSignOut } from '@/auth/session';
import { tokens } from '@/auth/tokens';
import { supportKeys } from '@/api/support';
import { env } from '@/config/env';
import i18n from '@/i18n';
import { toast } from '@/store/toast';

let e2eeModulePromise: Promise<typeof import('@/e2ee/mobile')> | null = null;
function loadMobileE2ee() {
  e2eeModulePromise ??= import('@/e2ee/mobile');
  return e2eeModulePromise;
}

interface RealtimeState {
  connected: boolean;
  /** Thread ids where the other person is typing right now. */
  typing: Record<string, boolean>;
  /** Thread ids where the other side has the conversation open (Q-S2). */
  peerOnline: Record<string, boolean>;
}

export const useRealtime = create<RealtimeState>(() => ({
  connected: false,
  typing: {},
  peerOnline: {},
}));

interface Ack<T = Record<string, unknown>> {
  ok: boolean;
  error?: { code: string; message: string };
  message?: ChatMessage;
  data?: T;
}

const BACKGROUND_GRACE_MS = 30_000;
const TYPING_VISIBLE_MS = 4000;
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
let socket: Socket | null = null;
let backgroundTimer: ReturnType<typeof setTimeout> | null = null;
let appStateSub: { remove: () => void } | null = null;
let tokenUnsub: (() => void) | null = null;
const joined = new Set<string>();
let activeThreadId: string | null = null;
let e2eeDeviceId: string | undefined;
let backoffTimer: ReturnType<typeof setTimeout> | null = null;
let presenceTimer: ReturnType<typeof setInterval> | null = null;

/** The app's E2EE device id, sent in the handshake so the server joins `device:{id}`. */
export function setSocketE2eeDevice(deviceId: string | undefined) {
  e2eeDeviceId = deviceId;
}

const authPayload = (token: string) => ({ token, ...(e2eeDeviceId ? { e2eeDeviceId } : {}) });

const DELIVERED_COALESCE_MS = 1000;
const deliveredPending = new Map<string, number>();
const deliveredSent = new Map<string, number>();
const deliveredTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** At most one `delivered` per thread per second with the highest id seen (server keeps it monotonic). */
export function markDelivered(threadId: string, messageId: string | number) {
  const id = Number(messageId);
  if (!Number.isFinite(id) || id <= 0) return;
  if (id > (deliveredPending.get(threadId) ?? 0)) deliveredPending.set(threadId, id);
  if (deliveredTimers.has(threadId)) return;
  deliveredTimers.set(
    threadId,
    setTimeout(() => {
      deliveredTimers.delete(threadId);
      const pending = deliveredPending.get(threadId) ?? 0;
      deliveredPending.delete(threadId);
      if (pending <= (deliveredSent.get(threadId) ?? 0) || !socket?.connected) return;
      deliveredSent.set(threadId, pending);
      socket.emit('delivered', { threadId, lastDeliveredMessageId: pending });
    }, DELIVERED_COALESCE_MS)
  );
}

async function queryPresence(threadId: string) {
  const connection = socket;
  if (!connection?.connected) return;
  const ack = (await connection
    .timeout(8000)
    .emitWithAck('presence.query', { threadId })
    .catch(() => null)) as (Ack & { peers?: unknown[] }) | null;
  if (socket !== connection || !connection.connected || !joined.has(threadId)) return;
  const online = Boolean(ack?.ok && Array.isArray(ack.peers) && ack.peers.length > 0);
  useRealtime.setState((state) => ({ peerOnline: { ...state.peerOnline, [threadId]: online } }));
}

const INVALIDATE_DEBOUNCE_MS = 300;
const invalidateTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** One refetch per key for a burst (foreground reconnect plus a run of `message.new` events). */
function invalidate(queryKey: readonly unknown[]) {
  const id = JSON.stringify(queryKey);
  const pending = invalidateTimers.get(id);
  if (pending) clearTimeout(pending);
  invalidateTimers.set(
    id,
    setTimeout(() => {
      invalidateTimers.delete(id);
      void queryClient.invalidateQueries({ queryKey });
    }, INVALIDATE_DEBOUNCE_MS)
  );
}

function lastMessageId(threadId: string): number {
  const data = queryClient.getQueryData<MessagesData>(keys.chat.messages(threadId));
  let max = 0;
  for (const page of data?.pages ?? []) {
    for (const message of page.items) max = Math.max(max, Number(message.id) || 0);
  }
  return max;
}

let e2eeReconnected = false;

/** Starts this install's E2EE device when the flag is on, then rejoins with its device room. */
async function bootstrapE2ee(connection: Socket) {
  const me = queryClient.getQueryData<MeResponse>(keys.me);
  const memberId = me?.user?.id;
  if (!memberId || !me?.featureFlags?.e2eeChat) return;
  const { ensureMobileE2ee, mobileE2ee } = await loadMobileE2ee();
  if (socket !== connection || !(await ensureMobileE2ee(memberId)) || socket !== connection) return;
  setSocketE2eeDevice(mobileE2ee().clientDeviceId);
  if (!e2eeReconnected && socket?.connected) {
    // The device room is joined at handshake: reconnect once with the device id.
    e2eeReconnected = true;
    const token = tokens.getAccess();
    if (token) socket.auth = authPayload(token);
    socket.disconnect().connect();
    return;
  }
  void mobileE2ee()
    .sync()
    .catch(() => undefined);
}

async function resync(connection: Socket) {
  invalidate(keys.notifications.all);
  invalidate(keys.chat.threads);
  for (const threadId of joined) {
    await connection
      .timeout(8000)
      .emitWithAck('thread.join', { threadId })
      .catch(() => null);
    if (socket !== connection) return;
    if (!joined.has(threadId)) continue;
    void queryPresence(threadId);
    const after = lastMessageId(threadId);
    if (!after) continue;
    try {
      const page = await fetchMessagesAfter(threadId, after);
      if (socket !== connection) return;
      queryClient.setQueryData<MessagesData>(keys.chat.messages(threadId), (data) =>
        page.items.reduce<MessagesData | undefined>((acc, m) => upsertMessage(acc, m), data)
      );
      const last = page.items[page.items.length - 1];
      if (last) markDelivered(threadId, last.id);
    } catch {
      // Next reconnect retries.
    }
  }
}

function bindEvents(s: Socket) {
  s.on('connect', () => {
    useRealtime.setState({ connected: true });
    void resync(s);
    void bootstrapE2ee(s).catch(() => undefined);
  });
  s.on('e2ee.handshake', (payload: { threadId?: string }) => {
    void loadMobileE2ee()
      .then(({ mobileE2ee }) => mobileE2ee().sync())
      .then(() => {
        if (socket === s && payload.threadId) invalidate(keys.chat.messages(payload.threadId));
      })
      .catch(() => undefined);
  });
  s.on('e2ee.devices.changed', (payload: { threadId?: string }) => {
    if (payload.threadId)
      void loadMobileE2ee()
        .then(({ mobileE2ee }) => mobileE2ee().reconcile(payload.threadId as string))
        .catch(() => undefined);
  });
  s.on('e2ee.keypackages.low', () => {
    void loadMobileE2ee()
      .then(({ mobileE2ee }) => mobileE2ee().refill())
      .catch(() => undefined);
  });
  s.on('disconnect', () => useRealtime.setState({ connected: false }));
  s.on('connect_error', async (error: Error & { data?: { code?: string } }) => {
    useRealtime.setState({ connected: false });
    // Handshake rejections are final for socket.io: each recoverable code reconnects by hand.
    const code = error.data?.code ?? error.message;
    if (code === 'AUTH_REQUIRED' || code === 'SESSION_INVALID') {
      const payload = await refreshSession().catch(() => null);
      if (payload && socket === s) {
        s.auth = authPayload(payload.accessToken);
        s.connect();
      }
    } else if (code === 'TOO_MANY_CONNECTIONS') {
      if (backoffTimer) clearTimeout(backoffTimer);
      backoffTimer = setTimeout(() => socket?.connect(), 30_000);
    }
    // ACCOUNT_BLOCKED: stay disconnected; REST reports the account state.
  });
  s.on(
    'receipt.updated',
    (payload: {
      threadId: string;
      side: 'COMPANY' | 'TALENT';
      lastDeliveredMessageId: string;
      lastReadMessageId?: string | null;
    }) => {
      // Only the other side's pointers drive my ticks.
      queryClient.setQueryData<ChatThread>(keys.chat.thread(payload.threadId), (thread) =>
        thread && thread.role !== payload.side
          ? {
              ...thread,
              peerReceipt: {
                lastDeliveredMessageId: payload.lastDeliveredMessageId,
                lastReadMessageId: payload.lastReadMessageId ?? null,
              },
            }
          : thread
      );
    }
  );
  s.on('presence.updated', (payload: { threadId: string }) => {
    if (joined.has(payload.threadId)) void queryPresence(payload.threadId);
  });

  s.on('message.new', (message: ChatMessage) => {
    queryClient.setQueryData<MessagesData>(keys.chat.messages(message.threadId), (data) =>
      data ? upsertMessage(data, message) : data
    );
    invalidate(keys.chat.threads);
    invalidate(keys.chat.thread(message.threadId));
  });
  s.on('message.updated', (message: ChatMessage) => {
    queryClient.setQueryData<MessagesData>(keys.chat.messages(message.threadId), (data) =>
      data ? upsertMessage(data, message) : data
    );
  });
  s.on('thread.updated', (payload: { threadId?: string; id?: string; lastMessageId?: string }) => {
    const id = payload.threadId ?? payload.id;
    if (id && payload.lastMessageId) markDelivered(id, payload.lastMessageId);
    if (id) {
      invalidate(keys.chat.thread(id));
      invalidate(keys.chat.terms(id));
    }
    invalidate(keys.chat.threads);
  });
  // Support conversations: replies from the team and status changes.
  s.on('support.message', () => invalidate(supportKeys.all));
  s.on('support.updated', () => invalidate(supportKeys.all));
  s.on('typing', (payload: { threadId: string }) => {
    const { threadId } = payload;
    useRealtime.setState((state) => ({ typing: { ...state.typing, [threadId]: true } }));
    const previous = typingTimers.get(threadId);
    if (previous) clearTimeout(previous);
    typingTimers.set(
      threadId,
      setTimeout(() => {
        typingTimers.delete(threadId);
        useRealtime.setState((state) => ({ typing: { ...state.typing, [threadId]: false } }));
      }, TYPING_VISIBLE_MS)
    );
  });
  s.on('unread.count', (payload: { notifications?: number }) => {
    if (typeof payload.notifications === 'number') {
      queryClient.setQueryData(keys.notifications.unread, { notifications: payload.notifications });
    }
    invalidate(keys.chat.threads);
  });
  s.on('notification.new', (notification: AppNotification) => {
    queryClient.setQueryData<{ pages: Page<AppNotification>[]; pageParams: unknown[] }>(
      keys.notifications.list,
      (data) => {
        if (!data || !data.pages[0]) return data;
        const [first, ...rest] = data.pages;
        return { ...data, pages: [{ ...first, items: [notification, ...first.items] }, ...rest] };
      }
    );
    invalidate(keys.notifications.unread);
    // Status changes arrive as notifications: refresh what they describe.
    const domain = notification.type.split('.')[0];
    if (domain === 'application' || domain === 'audition' || domain === 'negotiation') {
      invalidate(keys.applications.all);
      invalidate(['listings', 'applicants']);
    }
    if (domain === 'listing') {
      invalidate(keys.listings.all);
    }
    if (domain === 'credits' || domain === 'chat') {
      invalidate(keys.wallet);
      invalidate(keys.chat.threads);
    }
    if (domain === 'company' || domain === 'kyc' || domain === 'guardian' || domain === 'account') {
      invalidate(keys.me);
      invalidate(keys.company);
      invalidate(keys.talentMe);
      invalidate(keys.kyc);
    }
    const isOpenChat =
      notification.type.startsWith('chat') &&
      activeThreadId !== null &&
      notification.deepLink?.includes(activeThreadId);
    if (!isOpenChat) toast.info(notification.title);
  });
  s.on('session.revoked', () => {
    void endSessionLocally(i18n.t('You were signed out on this device.'));
  });
  s.on('workspace.changed', () => {
    void queryClient.invalidateQueries({ queryKey: keys.me });
    s.once('disconnect', () => s.connect());
  });
}

function connect() {
  const token = tokens.getAccess();
  if (!token) return;
  if (socket) {
    if (!socket.connected) {
      socket.auth = authPayload(token);
      socket.connect();
    }
    return;
  }
  socket = io(env.socketUrl, {
    path: '/socket.io',
    transports: ['websocket'],
    auth: authPayload(token),
    reconnectionDelayMax: 10_000,
  });
  bindEvents(socket);
}

function onAppState(state: AppStateStatus) {
  if (state === 'active') {
    if (backgroundTimer) clearTimeout(backgroundTimer);
    backgroundTimer = null;
    connect();
    return;
  }
  if (backgroundTimer) return;
  backgroundTimer = setTimeout(() => {
    backgroundTimer = null;
    socket?.disconnect();
  }, BACKGROUND_GRACE_MS);
}

/** Starts the realtime service for the signed-in session. */
export function startRealtime() {
  connect();
  appStateSub?.remove();
  appStateSub = AppState.addEventListener('change', onAppState);
  tokenUnsub?.();
  tokenUnsub = tokens.onAccessChange((token) => {
    if (socket && token) socket.auth = authPayload(token);
  });
}

export function stopRealtime() {
  appStateSub?.remove();
  appStateSub = null;
  tokenUnsub?.();
  tokenUnsub = null;
  if (backgroundTimer) clearTimeout(backgroundTimer);
  backgroundTimer = null;
  if (backoffTimer) clearTimeout(backoffTimer);
  backoffTimer = null;
  if (presenceTimer) clearInterval(presenceTimer);
  presenceTimer = null;
  for (const timer of typingTimers.values()) clearTimeout(timer);
  typingTimers.clear();
  for (const timer of invalidateTimers.values()) clearTimeout(timer);
  invalidateTimers.clear();
  for (const timer of deliveredTimers.values()) clearTimeout(timer);
  deliveredTimers.clear();
  deliveredPending.clear();
  deliveredSent.clear();
  joined.clear();
  activeThreadId = null;
  e2eeReconnected = false;
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
  useRealtime.setState({ connected: false, typing: {}, peerOnline: {} });
}

onSignOut(stopRealtime);
// Sign-out forgets this install's E2EE keys and decrypted history.
onSignOut(() => {
  setSocketE2eeDevice(undefined);
  if (e2eeModulePromise) {
    void e2eeModulePromise.then(({ wipeMobileE2ee }) => wipeMobileE2ee());
  }
});

export function joinThread(threadId: string) {
  joined.add(threadId);
  activeThreadId = threadId;
  void socket
    ?.timeout(8000)
    .emitWithAck('thread.join', { threadId })
    .then(() => queryPresence(threadId))
    .catch(() => null);
  // A crashed peer drops out of presence after 60 s without an event: re-check.
  if (presenceTimer) clearInterval(presenceTimer);
  presenceTimer = setInterval(() => {
    if (activeThreadId) void queryPresence(activeThreadId);
  }, 60_000);
}

export function leaveThread(threadId: string) {
  joined.delete(threadId);
  if (activeThreadId === threadId) {
    activeThreadId = null;
    if (presenceTimer) clearInterval(presenceTimer);
    presenceTimer = null;
  }
  useRealtime.setState((state) => ({ peerOnline: { ...state.peerOnline, [threadId]: false } }));
  socket?.emit('thread.leave', { threadId });
}

export function sendTyping(threadId: string) {
  socket?.emit('typing', { threadId });
}

/**
 * Sends over the socket when connected (ack carries the stored message);
 * null means the caller should use the REST fallback.
 */
export async function sendOverSocket(
  threadId: string,
  clientMsgId: string,
  content: string | { ciphertext: string; epoch: number; deviceId: string }
): Promise<ChatMessage | null> {
  if (!socket?.connected) return null;
  const body = typeof content === 'string' ? { text: content } : content;
  const ack = (await socket
    .timeout(10_000)
    .emitWithAck('message.send', { threadId, clientMsgId, ...body })
    .catch(() => null)) as Ack | null;
  if (!ack) return null;
  if (!ack.ok) {
    const error = new Error(ack.error?.message ?? 'Message not sent') as Error & { code?: string };
    error.code = ack.error?.code;
    throw error;
  }
  return ack.message ?? null;
}
