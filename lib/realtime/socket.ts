/**
 * Socket.io client for the API's `/chat` namespace (docs/REALTIME.md). The
 * browser connects straight to the API origin (Vercel functions cannot hold
 * WebSockets) with the in-memory access token in the handshake; when the
 * token rotates the socket re-authenticates.
 */
import { io, type Socket } from "socket.io-client";
import { currentSessionScope } from "@/lib/auth/session-scope";
import { getAccessToken, refreshAccessToken } from "@/lib/bff-api-client";

export interface Ack<T = Record<string, unknown>> {
  ok: boolean;
  error?: { code: string; message: string };
  data?: T;
  [key: string]: unknown;
}

/** NEXT_PUBLIC_API_WS_URL (wss://api…) → the http(s) origin socket.io expects. */
export function socketOrigin(): string | null {
  const raw =
    process.env.NEXT_PUBLIC_API_WS_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const protocol =
      url.protocol === "wss:"
        ? "https:"
        : url.protocol === "ws:"
          ? "http:"
          : url.protocol;
    return `${protocol}//${url.host}`;
  } catch {
    return null;
  }
}

let socket: Socket | null = null;
let e2eeDeviceId: string | undefined;
let backoffTimer: ReturnType<typeof setTimeout> | undefined;

/** Handshake rejection codes (docs/REALTIME.md); also in `err.data.code`. */
export type HandshakeCode =
  | "AUTH_REQUIRED"
  | "SESSION_INVALID"
  | "ACCOUNT_BLOCKED"
  | "TOO_MANY_CONNECTIONS";

export function handshakeCode(error: Error & { data?: unknown }): string {
  const data = error.data as { code?: unknown } | undefined;
  return typeof data?.code === "string" ? data.code : error.message;
}

export function getSocket(): Socket | null {
  return socket;
}

/** The browser's E2EE device id, sent in the handshake so the server joins `device:{id}`. */
export function setSocketE2eeDevice(deviceId: string | undefined) {
  e2eeDeviceId = deviceId;
}

/** One connection per tab; reconnects with backoff and a fresh token. */
export function connectSocket(): Socket | null {
  if (socket) return socket;
  const origin = socketOrigin();
  if (!origin || typeof window === "undefined") return null;
  socket = io(`${origin}/chat`, {
    path: "/socket.io",
    transports: ["websocket"],
    autoConnect: false,
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 15_000,
    randomizationFactor: 0.5,
    auth: (cb) =>
      cb({
        token: getAccessToken(currentSessionScope()) ?? "",
        ...(e2eeDeviceId ? { e2eeDeviceId } : {}),
      }),
  });
  socket.on("connect_error", async (error) => {
    // A middleware rejection is final for socket.io (no auto-retry), so each
    // recoverable code reconnects by hand; `auth` is re-read on every attempt.
    const code = handshakeCode(error);
    if (code === "AUTH_REQUIRED" || code === "SESSION_INVALID") {
      const payload = await refreshAccessToken({
        scope: currentSessionScope(),
      }).catch(() => null);
      if (payload && socket && !socket.connected) socket.connect();
    } else if (code === "TOO_MANY_CONNECTIONS") {
      clearTimeout(backoffTimer);
      backoffTimer = setTimeout(() => socket?.connect(), 30_000);
    }
    // ACCOUNT_BLOCKED: stay disconnected; REST surfaces the account state.
  });
  socket.connect();
  return socket;
}

export function disconnectSocket() {
  clearTimeout(backoffTimer);
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
}

export function emitWithAck<T = Record<string, unknown>>(
  event: string,
  payload: unknown,
  timeoutMs = 8000,
): Promise<Ack<T>> {
  return new Promise((resolve) => {
    if (!socket?.connected) {
      resolve({ ok: false, error: { code: "OFFLINE", message: "Offline" } });
      return;
    }
    socket
      .timeout(timeoutMs)
      .emit(event, payload, (error: Error | null, ack: Ack<T>) => {
        if (error)
          resolve({
            ok: false,
            error: { code: "TIMEOUT", message: "No response" },
          });
        else resolve(ack);
      });
  });
}
