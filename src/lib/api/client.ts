/**
 * Typed fetch client for the API through the same-origin BFF:
 *   /api/v1/*   → product endpoints
 *   /api/auth/* → auth endpoints (refresh cookie stays first-party)
 *
 * Attaches the in-memory access token, retries once after a refresh on 401,
 * adds Idempotency-Key / X-Request-Id / Accept-Language, enforces a timeout
 * and unwraps the `{ success, data }` envelope into data or an ApiError.
 */

import { ApiError, type ApiErrorBody } from "@/lib/api/errors";
import {
  currentSessionScope,
  type SessionScope,
} from "@/lib/auth/session-scope";
import {
  clearSession,
  getAccessToken,
  refreshAccessToken,
} from "@/lib/bff-api-client";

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
let currentLocale = "en";

/** Accept-Language for every request (the member's saved locale wins server-side). */
export function setRequestLocale(locale: string) {
  currentLocale = locale;
}

export function buildQueryString(query?: Query): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [key, raw] of Object.entries(query)) {
    const values = Array.isArray(raw) ? raw : [raw];
    for (const value of values) {
      if (value === undefined || value === null || value === "") continue;
      params.append(key, String(value));
    }
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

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
    typeof body?.error === "string"
      ? { message: body.message ?? body.error }
      : (body?.error ?? { message: body?.message });
  const rawRetryAfter = response.headers.get("retry-after");
  const retryAfter = rawRetryAfter ? Number(rawRetryAfter) : NaN;
  throw new ApiError(response.status, errorBody, {
    retryAfterSeconds:
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  });
}

function buildRequestHeaders(
  base: "/api/v1" | "/api/auth",
  options: RequestOptions,
  token: string | null,
  scope: SessionScope,
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Language": currentLocale,
    "X-Request-Id": newId(),
  };
  if (base === "/api/auth") headers["X-Session-Scope"] = scope;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] =
      typeof options.idempotencyKey === "string"
        ? options.idempotencyKey
        : newId();
  }
  return headers;
}

async function send<T>(
  base: "/api/v1" | "/api/auth",
  method: string,
  path: string,
  options: RequestOptions,
  token: string | null,
  scope: SessionScope,
): Promise<T> {
  const headers = buildRequestHeaders(base, options, token, scope);

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(new DOMException("Timeout", "TimeoutError")),
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  const abortFromCaller = () => controller.abort(options.signal?.reason);
  options.signal?.addEventListener("abort", abortFromCaller, { once: true });

  const clean = path.startsWith("/") ? path : `/${path}`;
  try {
    const response = await fetch(
      `${base}${clean}${buildQueryString(options.query)}`,
      {
        method,
        headers,
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        credentials: "same-origin",
        signal: controller.signal,
      },
    );
    return await parse<T>(response);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (options.signal?.aborted) throw error;
    const timedOut =
      error instanceof DOMException && error.name === "TimeoutError";
    throw new ApiError(0, {
      code: timedOut ? "TIMEOUT" : "NETWORK_ERROR",
    });
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abortFromCaller);
  }
}

/** Auth failures that a token refresh cannot fix. */
const NON_REFRESHABLE = new Set([
  "INVALID_CREDENTIALS",
  "OTP_INVALID",
  "MFA_CODE_INVALID",
  "MFA_TOKEN_INVALID",
  "WORK_EMAIL_CODE_INVALID",
  "ACCOUNT_DELETED",
  "STAFF_IDLE_TIMEOUT",
  "GOOGLE_TOKEN_INVALID",
]);

async function request<T>(
  base: "/api/v1" | "/api/auth",
  method: string,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const scope = currentSessionScope();
  const auth = options.auth !== false;
  let token = auth ? getAccessToken(scope) : null;
  if (auth && !token) {
    token =
      (
        await refreshAccessToken({ skipIfAbsent: true, scope }).catch(
          () => null,
        )
      )?.accessToken ?? null;
    if (!token) {
      throw new ApiError(401, { code: "SESSION_INVALID" });
    }
  }
  // A retried mutation must reuse its key so the server can replay it.
  const stable: RequestOptions =
    options.idempotencyKey === true
      ? { ...options, idempotencyKey: newId() }
      : options;
  try {
    return await send<T>(base, method, path, stable, token, scope);
  } catch (error) {
    if (
      !auth ||
      !(error instanceof ApiError) ||
      error.status !== 401 ||
      NON_REFRESHABLE.has(error.code)
    ) {
      if (error instanceof ApiError && error.code === "STAFF_IDLE_TIMEOUT") {
        clearSession({ broadcast: true, scope });
      }
      throw error;
    }
    const refreshed = await refreshAccessToken({ scope }).catch(() => null);
    if (!refreshed?.accessToken) throw error;
    return send<T>(base, method, path, stable, refreshed.accessToken, scope);
  }
}

function verbs(base: "/api/v1" | "/api/auth") {
  return {
    get: <T>(path: string, options?: Omit<RequestOptions, "body">) =>
      request<T>(base, "GET", path, options),
    post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>(base, "POST", path, { ...options, body: body ?? {} }),
    put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>(base, "PUT", path, { ...options, body: body ?? {} }),
    patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
      request<T>(base, "PATCH", path, { ...options, body: body ?? {} }),
    delete: <T>(path: string, options?: RequestOptions) =>
      request<T>(base, "DELETE", path, options),
  };
}

/** Product endpoints (`/api/v1/*`). */
export const api = verbs("/api/v1");
/** Auth endpoints (`/api/auth/*`). */
export const authApi = verbs("/api/auth");

/** Path segment escaping for ids coming from URLs or user input. */
export const seg = (value: string | number) =>
  encodeURIComponent(String(value));
