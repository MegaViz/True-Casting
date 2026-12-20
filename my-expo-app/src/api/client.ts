/**
 * Typed fetch client for the API (docs/API.md). Mobile talks to the API
 * directly with bearer tokens: X-Client mobile, X-App-Version, X-Device-Id,
 * Accept-Language. One refresh mutex serves every parallel 401; the
 * `{ success, data }` envelope is unwrapped into data or an ApiError.
 */
import * as Crypto from 'expo-crypto';

import { cachedDeviceId, getDeviceId } from '@/auth/device';
import { tokens } from '@/auth/tokens';
import { env } from '@/config/env';
import { ApiError, type ApiErrorBody, SESSION_END_CODES } from '@/api/errors';
import { parseContract, sessionSchema } from '@/api/schemas';
import type { SessionPayload } from '@/api/types';

export type QueryValue = string | number | boolean | null | undefined;
export type Query = Record<string, QueryValue | QueryValue[]>;

export interface RequestOptions {
  query?: Query;
  body?: unknown;
  /** Adds an Idempotency-Key; pass a string to reuse one across retries. */
  idempotencyKey?: string | boolean;
  signal?: AbortSignal;
  /** false for public endpoints (no token, no refresh). Default true. */
  auth?: boolean;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 20_000;
let currentLocale = 'en';

export function setRequestLocale(locale: string) {
  currentLocale = locale;
}

export function buildQueryString(query?: Query): string {
  if (!query) return '';
  const parts: string[] = [];
  for (const [key, raw] of Object.entries(query)) {
    const values = Array.isArray(raw) ? raw : [raw];
    for (const value of values) {
      if (value === undefined || value === null || value === '') continue;
      parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

export const newId = () => Crypto.randomUUID();

/** Path segment escaping for ids from routes or user input. */
export const seg = (value: string | number) => encodeURIComponent(String(value));

interface Envelope<T> {
  success?: boolean;
  data?: T;
  message?: string;
  error?: ApiErrorBody | string;
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let body: Envelope<T> | null = null;
  if (text) {
    try {
      body = JSON.parse(text) as Envelope<T>;
    } catch {
      body = null;
    }
  }
  if (response.ok && body?.success !== false) {
    return (body?.data ?? (body as unknown)) as T;
  }
  const errorBody: ApiErrorBody =
    typeof body?.error === 'string'
      ? { message: body.message ?? body.error }
      : (body?.error ?? { message: body?.message });
  const retryAfter = Number(response.headers.get('retry-after'));
  throw new ApiError(response.status, errorBody, {
    retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  });
}

/** Headers every API request carries (also used by the socket handshake). */
export function baseHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Language': currentLocale,
    'X-Client': 'mobile',
    'X-App-Version': env.appVersion,
  };
  const deviceId = cachedDeviceId();
  if (deviceId) headers['X-Device-Id'] = deviceId;
  return headers;
}

async function send<T>(
  method: string,
  path: string,
  options: RequestOptions,
  token: string | null
): Promise<T> {
  const headers = baseHeaders();
  headers['X-Request-Id'] = newId();
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] =
      typeof options.idempotencyKey === 'string' ? options.idempotencyKey : newId();
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const abortFromCaller = () => controller.abort();
  options.signal?.addEventListener('abort', abortFromCaller);

  const clean = path.startsWith('/') ? path : `/${path}`;
  try {
    const response = await fetch(`${env.apiBase}${clean}${buildQueryString(options.query)}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
    return await parse<T>(response);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, { code: timedOut ? 'TIMEOUT' : 'NETWORK_ERROR' });
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', abortFromCaller);
  }
}

// ─── Session refresh (single mutex) ─────────────────────────────────────────

type SessionListener = (payload: SessionPayload) => void;
type EndListener = (code: string) => void;
let onSession: SessionListener = () => {};
let onSessionEnd: EndListener = () => {};
let refreshing: Promise<SessionPayload | null> | null = null;

/** The session store registers how a new or a lost session is handled. */
export function registerSessionHandlers(handlers: {
  onSession: SessionListener;
  onSessionEnd: EndListener;
}) {
  onSession = handlers.onSession;
  onSessionEnd = handlers.onSessionEnd;
}

/** Applies a session payload: access in memory, refresh token in the secure store. */
export async function storeSession(payload: SessionPayload) {
  tokens.setAccess(payload.accessToken, payload.expiresIn);
  if (payload.refreshToken) await tokens.setRefresh(payload.refreshToken);
  onSession(payload);
}

/**
 * Rotates the refresh token. Parallel callers share one request. Returns null
 * when there is no session; ends the session on REFRESH_* failures.
 */
export function refreshSession(): Promise<SessionPayload | null> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const refreshToken = await tokens.getRefresh();
    if (!refreshToken) return null;
    await getDeviceId();
    try {
      const payload = parseContract(
        sessionSchema,
        await send<unknown>('POST', '/auth/refresh', { body: { refreshToken } }, null)
      );
      await storeSession(payload);
      return payload;
    } catch (error) {
      if (
        error instanceof ApiError &&
        (SESSION_END_CODES.has(error.code) || error.status === 401)
      ) {
        await tokens.clear();
        onSessionEnd(error.code);
        return null;
      }
      throw error;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Auth failures a refresh cannot fix. */
const NON_REFRESHABLE = new Set([
  // A wrong second-factor code on an authenticated route must not be submitted twice (T1).
  'MFA_CODE_INVALID',
  'MFA_TOKEN_INVALID',
  'INVALID_CREDENTIALS',
  'GOOGLE_TOKEN_INVALID',
  'OTP_INVALID',
  'WORK_EMAIL_CODE_INVALID',
  'ACCOUNT_DELETED',
  'ACCOUNT_BLOCKED',
]);

async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const auth = options.auth !== false;
  await getDeviceId();
  let token = auth ? tokens.getAccess() : null;
  if (auth && (!token || tokens.accessExpiresAt() - Date.now() < 15_000)) {
    token = (await refreshSession().catch(() => null))?.accessToken ?? token;
  }
  // A retried mutation must reuse its key so the server can replay it.
  const stable: RequestOptions =
    options.idempotencyKey === true ? { ...options, idempotencyKey: newId() } : options;
  try {
    return await send<T>(method, path, stable, token);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (auth && SESSION_END_CODES.has(error.code)) {
      await tokens.clear();
      onSessionEnd(error.code);
      throw error;
    }
    if (!auth || error.status !== 401 || NON_REFRESHABLE.has(error.code)) throw error;
    const refreshed = await refreshSession().catch(() => null);
    if (!refreshed?.accessToken) throw error;
    return send<T>(method, path, stable, refreshed.accessToken);
  }
}

export const api = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'body'>) =>
    request<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('POST', path, { ...options, body: body ?? {} }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('PUT', path, { ...options, body: body ?? {} }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('PATCH', path, { ...options, body: body ?? {} }),
  delete: <T>(path: string, options?: RequestOptions) => request<T>('DELETE', path, options),
};
