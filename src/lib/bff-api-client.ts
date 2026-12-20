/**
 * Access-token store for the browser. The JWT lives in module memory only
 * (never persisted); refreshes call the same-origin BFF (`/api/auth/refresh`),
 * which relays the HttpOnly refresh cookie to the API. State, locks, and
 * cross-tab broadcasts are partitioned by SessionScope ("member" vs "staff") so
 * a Super Admin session and a talent/company session can coexist in one browser.
 */
import type {
  AccountType,
  MemberRole,
  MemberStatus,
  OnboardingStep,
  SessionPayload,
} from "@/lib/api/types";
import {
  currentSessionScope,
  type SessionScope,
} from "@/lib/auth/session-scope";

const REFRESH_BUFFER_MS = 2 * 60 * 1000;
const MIN_REFRESH_DELAY_MS = 30 * 1000;
const FRESH_BROADCAST_MS = 5 * 1000;
const REFRESH_TIMEOUT_MS = 20 * 1000;
const NAV_HINT_TTL_MS = 30 * 60 * 1000;

/**
 * Non-PII routing hint cached in localStorage so full-page reloads can render
 * the workspace shell immediately while the HttpOnly refresh runs in parallel.
 * Contains no tokens, user IDs, names, emails, or phone numbers.
 */
export interface NavHint {
  accountType: AccountType | null;
  role: MemberRole;
  onboardingStep: OnboardingStep;
  status: MemberStatus;
  companyRole?: "OWNER" | "MEMBER";
  companySeatLocked?: boolean;
  expiresAt: number;
}

type ScopeConfig = {
  lockName: string;
  channelName: string;
  /** Non-sensitive hint that there is no refresh cookie (skips a 401 on load). */
  absentKey: string;
  /** Non-PII role/onboarding routing hint for instant shell render across page loads. */
  navHintKey: string;
};

const SCOPE_CONFIG: Record<SessionScope, ScopeConfig> = {
  member: {
    lockName: "tc-auth-refresh:member",
    channelName: "tc-auth:member",
    absentKey: "tc_session_absent",
    navHintKey: "tc_nav_hint",
  },
  staff: {
    lockName: "tc-auth-refresh:staff",
    channelName: "tc-auth:staff",
    absentKey: "tc_session_absent_staff",
    navHintKey: "tc_nav_hint_staff",
  },
};

type ChannelMessage =
  | { type: "refreshed"; payload: SessionPayload }
  | { type: "signed-out" };

type ScopeState = {
  inMemoryJwt: string | null;
  proactiveRefreshTimer: ReturnType<typeof setTimeout> | null;
  inFlight: Promise<SessionPayload | null> | null;
  lastBroadcast: { payload: SessionPayload; at: number } | null;
  channel: BroadcastChannel | null;
  bootRefresh: Promise<SessionPayload | null> | null;
  tokenListeners: Set<(token: string | null) => void>;
  sessionEndListeners: Set<(reason: string) => void>;
  remoteSessionListeners: Set<(payload: SessionPayload) => void>;
};

function createScopeState(): ScopeState {
  return {
    inMemoryJwt: null,
    proactiveRefreshTimer: null,
    inFlight: null,
    lastBroadcast: null,
    channel: null,
    bootRefresh: null,
    tokenListeners: new Set(),
    sessionEndListeners: new Set(),
    remoteSessionListeners: new Set(),
  };
}

const states: Record<SessionScope, ScopeState> = {
  member: createScopeState(),
  staff: createScopeState(),
};

function getChannel(scope: SessionScope): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined")
    return null;
  const state = states[scope];
  if (!state.channel) {
    state.channel = new BroadcastChannel(SCOPE_CONFIG[scope].channelName);
    state.channel.onmessage = (event: MessageEvent<ChannelMessage>) => {
      const message = event.data;
      if (message?.type === "refreshed" && message.payload?.accessToken) {
        state.lastBroadcast = { payload: message.payload, at: Date.now() };
        applyToken(
          scope,
          message.payload.accessToken,
          message.payload.expiresIn,
        );
        writeNavHint(scope, message.payload.user);
        for (const listener of state.remoteSessionListeners)
          listener(message.payload);
      } else if (message?.type === "signed-out") {
        clearNavHint(scope);
        applyToken(scope, null);
        notifySessionEnd(scope, "signed-out-elsewhere");
      }
    };
  }
  return state.channel;
}

function notifySessionEnd(scope: SessionScope, reason: string) {
  for (const listener of states[scope].sessionEndListeners) listener(reason);
}

function readFlag(scope: SessionScope): boolean {
  try {
    return localStorage.getItem(SCOPE_CONFIG[scope].absentKey) === "1";
  } catch {
    return false;
  }
}

function writeFlag(scope: SessionScope, absent: boolean) {
  try {
    const key = SCOPE_CONFIG[scope].absentKey;
    if (absent) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable (private mode); the hint is optional.
  }
}

export function readNavHint(
  scope: SessionScope = currentSessionScope(),
): NavHint | null {
  try {
    if (readFlag(scope)) return null;
    const raw = localStorage.getItem(SCOPE_CONFIG[scope].navHintKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NavHint>;
    if (
      typeof parsed.expiresAt !== "number" ||
      parsed.expiresAt <= Date.now() ||
      !parsed.role ||
      !parsed.onboardingStep ||
      !parsed.status
    ) {
      localStorage.removeItem(SCOPE_CONFIG[scope].navHintKey);
      return null;
    }
    return parsed as NavHint;
  } catch {
    return null;
  }
}

export function writeNavHint(
  scope: SessionScope,
  user: Pick<
    SessionPayload["user"],
    "accountType" | "role" | "onboardingStep" | "status"
  >,
  extras?: { companyRole?: "OWNER" | "MEMBER"; companySeatLocked?: boolean },
) {
  try {
    const existing = readNavHint(scope);
    const hint: NavHint = {
      accountType: user.accountType,
      role: user.role,
      onboardingStep: user.onboardingStep,
      status: user.status,
      companyRole: extras?.companyRole ?? existing?.companyRole,
      companySeatLocked:
        extras?.companySeatLocked ?? existing?.companySeatLocked,
      expiresAt: Date.now() + NAV_HINT_TTL_MS,
    };
    localStorage.setItem(SCOPE_CONFIG[scope].navHintKey, JSON.stringify(hint));
  } catch {
    // Storage unavailable; optional cache.
  }
}

function clearNavHint(scope: SessionScope) {
  try {
    localStorage.removeItem(SCOPE_CONFIG[scope].navHintKey);
  } catch {
    // Storage unavailable.
  }
}

function schedule(scope: SessionScope, expiresInSec?: number) {
  const state = states[scope];
  if (state.proactiveRefreshTimer) clearTimeout(state.proactiveRefreshTimer);
  state.proactiveRefreshTimer = null;
  if (!state.inMemoryJwt) return;
  const lifetimeMs =
    typeof expiresInSec === "number" && expiresInSec > 0
      ? expiresInSec * 1000
      : 10 * 60 * 1000;
  const delay = Math.max(MIN_REFRESH_DELAY_MS, lifetimeMs - REFRESH_BUFFER_MS);
  state.proactiveRefreshTimer = setTimeout(() => {
    state.proactiveRefreshTimer = null;
    refreshAccessToken({ scope }).catch(() => {});
  }, delay);
}

function applyToken(
  scope: SessionScope,
  token: string | null,
  expiresInSec?: number,
) {
  const state = states[scope];
  state.inMemoryJwt = token;
  schedule(scope, expiresInSec);
  for (const listener of state.tokenListeners) listener(token);
}

/** Current access token for the given (or active) scope, or null. */
export function getAccessToken(
  scope: SessionScope = currentSessionScope(),
): string | null {
  return states[scope].inMemoryJwt;
}

/** Stores a token from sign-in / OTP / MFA and tells same-scope tabs. */
export function setSession(
  payload: SessionPayload,
  scope: SessionScope = currentSessionScope(),
) {
  const ch = getChannel(scope);
  writeFlag(scope, false);
  writeNavHint(scope, payload.user);
  applyToken(scope, payload.accessToken, payload.expiresIn);
  ch?.postMessage({
    type: "refreshed",
    payload,
  } satisfies ChannelMessage);
}

/** Clears the local session for the given (or active) scope. */
export function clearSession(options?: {
  broadcast?: boolean;
  scope?: SessionScope;
}) {
  const scope = options?.scope ?? currentSessionScope();
  writeFlag(scope, true);
  clearNavHint(scope);
  applyToken(scope, null);
  if (options?.broadcast)
    getChannel(scope)?.postMessage({
      type: "signed-out",
    } satisfies ChannelMessage);
}

export function onTokenChange(
  listener: (token: string | null) => void,
  scope: SessionScope = currentSessionScope(),
) {
  const listeners = states[scope].tokenListeners;
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Fires when the session ends outside the user's own action in this tab. */
export function onSessionEnd(
  listener: (reason: string) => void,
  scope: SessionScope = currentSessionScope(),
) {
  const listeners = states[scope].sessionEndListeners;
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Another same-scope tab signed in or rotated; that scope's cookie belongs to that member. */
export function onRemoteSession(
  listener: (payload: SessionPayload) => void,
  scope: SessionScope = currentSessionScope(),
) {
  const listeners = states[scope].remoteSessionListeners;
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export class RefreshError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
  ) {
    super(code ?? `Refresh failed (${status})`);
    this.name = "RefreshError";
  }

  /** 401/403: the refresh cookie is gone or revoked; the user must sign in. */
  get definitive(): boolean {
    return this.status === 401 || this.status === 403;
  }
}

async function postRefresh(scope: SessionScope): Promise<SessionPayload> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REFRESH_TIMEOUT_MS);
  try {
    const response = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        "X-Session-Scope": scope,
      },
      body: "{}",
      signal: controller.signal,
    });
    const body = (await response.json().catch(() => null)) as {
      data?: SessionPayload;
      error?: { code?: string };
    } | null;
    if (!response.ok || !body?.data?.accessToken) {
      throw new RefreshError(response.status, body?.error?.code);
    }
    return body.data;
  } catch (error) {
    if (error instanceof RefreshError) throw error;
    throw new RefreshError(0, "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

async function withRefreshLock<T>(
  scope: SessionScope,
  task: () => Promise<T>,
): Promise<T> {
  const locks =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { locks?: LockManager }).locks
      : undefined;
  if (!locks?.request) return task();
  return locks.request(
    SCOPE_CONFIG[scope].lockName,
    { mode: "exclusive" },
    task,
  ) as Promise<T>;
}

/**
 * Rotates the refresh cookie into a fresh access token. Concurrent callers in
 * a tab share one promise; other same-scope tabs wait on the lock and reuse
 * the token the winner broadcast. Resolves `null` when there is no session;
 * transient failures throw a non-definitive RefreshError and keep the token.
 */
export function refreshAccessToken(options?: {
  /** Skip the request when this browser is known to be signed out. */
  skipIfAbsent?: boolean;
  scope?: SessionScope;
}): Promise<SessionPayload | null> {
  const scope = options?.scope ?? currentSessionScope();
  const state = states[scope];
  if (options?.skipIfAbsent && readFlag(scope)) return Promise.resolve(null);
  if (state.inFlight) return state.inFlight;
  getChannel(scope);
  const startedAt = Date.now();
  state.inFlight = withRefreshLock(scope, async () => {
    // Another same-scope tab rotated while we waited for the lock: reuse its token.
    if (
      state.lastBroadcast &&
      state.lastBroadcast.at >= startedAt - FRESH_BROADCAST_MS
    ) {
      applyToken(
        scope,
        state.lastBroadcast.payload.accessToken,
        state.lastBroadcast.payload.expiresIn,
      );
      return state.lastBroadcast.payload;
    }
    const payload = await postRefresh(scope);
    setSession(payload, scope);
    return payload;
  })
    .catch((error: unknown) => {
      if (error instanceof RefreshError && error.definitive) {
        const hadSession = state.inMemoryJwt !== null;
        clearSession({ scope });
        if (hadSession)
          notifySessionEnd(scope, error.code ?? "session-expired");
        return null;
      }
      throw error;
    })
    .finally(() => {
      state.inFlight = null;
    });
  return state.inFlight;
}

type BootRefreshHandle = {
  scope: SessionScope;
  promise: Promise<{
    ok: boolean;
    status: number;
    body: { data?: SessionPayload; error?: { code?: string } } | null;
  }>;
};

function takePreloadedBootRefresh(
  scope: SessionScope,
): Promise<SessionPayload | null> | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & { __tcBootRefresh?: BootRefreshHandle };
  const handle = win.__tcBootRefresh;
  if (!handle || handle.scope !== scope) return null;
  delete win.__tcBootRefresh;
  const state = states[scope];
  getChannel(scope);
  state.inFlight = handle.promise
    .then((result) => {
      if (result.ok && result.body?.data?.accessToken) {
        setSession(result.body.data, scope);
        return result.body.data;
      }
      throw new RefreshError(result.status, result.body?.error?.code);
    })
    .catch((error: unknown) => {
      if (error instanceof RefreshError && error.definitive) {
        const hadSession = state.inMemoryJwt !== null;
        clearSession({ scope });
        if (hadSession)
          notifySessionEnd(scope, error.code ?? "session-expired");
        return null;
      }
      throw error;
    })
    .finally(() => {
      state.inFlight = null;
    });
  return state.inFlight;
}

/**
 * Session restore starts when this module loads (before React hydrates), not
 * in an AuthProvider effect, which takes the result once via `takeBootRefresh`.
 * When the early <head> boot script already started the fetch, adopt it.
 */
if (typeof window !== "undefined") {
  const initialScope = currentSessionScope();
  const pending =
    takePreloadedBootRefresh(initialScope) ??
    refreshAccessToken({
      skipIfAbsent: true,
      scope: initialScope,
    });
  pending.catch(() => {}); // the consumer handles the failure; avoid an unhandled rejection
  states[initialScope].bootRefresh = pending;
}

export function takeBootRefresh(
  scope: SessionScope = currentSessionScope(),
): Promise<SessionPayload | null> | null {
  const state = states[scope];
  const pending = state.bootRefresh;
  state.bootRefresh = null;
  return pending;
}

/** Catch up on an expired token when the tab becomes visible again. */
export function refreshOnVisibility() {
  const scope = currentSessionScope();
  if (document.visibilityState === "visible" && states[scope].inMemoryJwt) {
    refreshAccessToken({ scope }).catch(() => {});
  }
}

const DEVICE_ID_KEY = "tc_device_id";

/** Stable random id for this browser (required by OTP verify; not personal data). */
export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[A-Za-z0-9._:-]{8,64}$/.test(existing)) return existing;
    const created = `web-${crypto.randomUUID()}`;
    localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return `web-${crypto.randomUUID()}`;
  }
}
