import { type NextRequest, NextResponse } from "next/server";
import {
  clientIpHeaders,
  firstForwardedIp,
  isTrustedOrigin,
  MUTATING_METHODS,
  siteOrigins,
} from "@/lib/server/bff-security";
import { BACKEND_URL } from "@/lib/server/config";

type BackendProxyOptions = {
  backendPathPrefix: "/api/auth" | "/api/v1";
  pathParts: string[];
  copyAuthCookies?: boolean;
};

const HOP_BY_HOP_HEADERS = new Set([
  "content-encoding",
  "connection",
  "content-length",
  "expect",
  "host",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const CLIENT_CONTROLLED_PROXY_HEADERS = new Set([
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
]);
// Media never passes through the BFF (presigned uploads), so JSON bodies stay small.
const MAX_PROXY_BODY_BYTES = 1024 * 1024;

function getSetCookieHeaders(headers: Headers): string[] {
  return headers.getSetCookie();
}

function isLocalHttpRequest(request: NextRequest): boolean {
  const url = new URL(request.url);
  return (
    url.protocol === "http:" &&
    (url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "::1")
  );
}

/**
 * Whether it is safe to strip the `Secure` attribute off a relayed cookie.
 *
 * Stripping `Secure` exists for ONE purpose: letting cookies be stored on a
 * plain-http `http://localhost` during local development. It must NEVER happen
 * in production, for two reasons:
 *   1. On Vercel a Route Handler's `request.url` is the *internal* address
 *      (often `http://localhost:3000/...`), so `isLocalHttpRequest()` returns
 *      true even in prod which previously stripped `Secure` from the relayed
 *      refresh cookie on every production request.
 *   2. A `SameSite=None` cookie WITHOUT `Secure` is rejected outright by every
 *      browser. Our cross-domain prod setup (frontend .com / backend .in) forces
 *      `SameSite=None; Secure`, so stripping `Secure` silently drops the
 *      refresh-token cookie entirely the session then dies as soon as the
 *      short-lived access token expires.
 */
function canStripSecure(request: NextRequest, cookie: string): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (/samesite=none/i.test(cookie) && !isLocalHttpRequest(request))
    return false;
  return isLocalHttpRequest(request);
}

function rewriteSetCookieForFrontend(
  cookie: string,
  request: NextRequest,
): string {
  const stripSecure = canStripSecure(request, cookie);
  const parts = cookie
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part && !part.toLowerCase().startsWith("domain="));

  return parts
    .map((part) => {
      if (
        part.toLowerCase() === "path=/auth/refresh" ||
        part.toLowerCase() === "path=/api/auth/refresh"
      ) {
        return "Path=/api/auth";
      }
      if (stripSecure && part.toLowerCase() === "secure") {
        return "";
      }
      if (stripSecure && part.toLowerCase().startsWith("samesite=none")) {
        return "SameSite=Lax";
      }
      return part;
    })
    .filter(Boolean)
    .join("; ");
}

function copyResponseHeaders(from: Headers, to: NextResponse) {
  for (const [key, value] of from.entries()) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower) || lower === "set-cookie") continue;
    to.headers.set(key, value);
  }
}

/** Headers a browser must never be able to set on the API request. */
const BFF_OWNED_HEADERS = new Set([
  "x-client",
  "x-tc-client-ip",
  "x-tc-ts",
  "x-tc-sig",
]);
const UPSTREAM_TIMEOUT_MS = 20_000;

/** Origin the request was addressed to (scheme + Host), for previews. */
function selfOrigin(request: NextRequest): string | null {
  // Host is set by the browser (a cross-site page cannot change it);
  // x-forwarded-host is ignored because a client could send it.
  const host = request.headers.get("host");
  if (!host) return null;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  return `${local ? "http" : "https"}://${host}`;
}

function trustedClientIp(request: NextRequest): string | null {
  // Vercel owns x-vercel-forwarded-for; elsewhere TRUSTED_CLIENT_IP_HEADER names
  // the header your edge overwrites (never one a client can set).
  const customIpHeader =
    process.env.TRUSTED_CLIENT_IP_HEADER?.trim().toLowerCase();
  return firstForwardedIp(
    request.headers.get("x-vercel-forwarded-for") ||
      (customIpHeader ? request.headers.get(customIpHeader) : null),
  );
}

let warnedNoIp = false;

function buildForwardHeaders(request: NextRequest): Headers {
  const headers = new Headers();

  for (const [key, value] of request.headers.entries()) {
    const lower = key.toLowerCase();
    if (
      HOP_BY_HOP_HEADERS.has(lower) ||
      CLIENT_CONTROLLED_PROXY_HEADERS.has(lower) ||
      BFF_OWNED_HEADERS.has(lower)
    )
      continue;
    if (lower === "accept-encoding") continue;
    headers.set(key, value);
  }

  const publicOrigin =
    siteOrigins(process.env)[0] ?? selfOrigin(request) ?? undefined;
  if (publicOrigin) headers.set("x-forwarded-host", new URL(publicOrigin).host);
  headers.set("x-forwarded-proto", "https");
  headers.set("x-client", "web");

  const ip = trustedClientIp(request);
  if (!ip && process.env.NODE_ENV === "production" && !warnedNoIp) {
    warnedNoIp = true;
    console.warn(
      "No trusted client IP header (x-vercel-forwarded-for or TRUSTED_CLIENT_IP_HEADER): API rate limits will see one IP for all web users.",
    );
  }
  if (ip) headers.set("x-forwarded-for", ip);
  for (const [name, value] of Object.entries(
    clientIpHeaders(process.env.BFF_SHARED_SECRET?.trim(), ip),
  )) {
    headers.set(name, value);
  }

  // The browser's own Origin is forwarded unchanged (validated in
  // proxyToBackend for mutations); the BFF never fabricates one.
  return headers;
}

function removeRefreshTokenFromPayload<T>(payload: T): T {
  if (!payload || typeof payload !== "object") return payload;
  const data = (payload as { data?: unknown }).data;
  if (data && typeof data === "object" && "refreshToken" in data) {
    delete (data as { refreshToken?: unknown }).refreshToken;
  }
  return payload;
}

function backendOriginHeader(): string {
  return new URL(BACKEND_URL).origin;
}

function tooLarge() {
  return NextResponse.json(
    {
      success: false,
      error: { code: "PAYLOAD_TOO_LARGE", message: "Request is too large" },
    },
    { status: 413 },
  );
}

/** Reads a stream up to `max` bytes: undefined when empty, null when over the cap. */
async function readCapped(
  stream: ReadableStream<Uint8Array> | null,
  max: number,
): Promise<Uint8Array<ArrayBuffer> | null | undefined> {
  if (!stream) return undefined;
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  if (total === 0) return undefined;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Next decodes `%2e%2e` to `..`, and fetch would then normalise it out of the API prefix. */
const SAFE_SEGMENT = /^(?!\.{1,2}$)[^/\\]+$/;

export async function proxyToBackend(
  request: NextRequest,
  options: BackendProxyOptions,
) {
  if (!options.pathParts.every((part) => SAFE_SEGMENT.test(part)))
    return NextResponse.json(
      { success: false, error: { code: "NOT_FOUND", message: "Not found" } },
      { status: 404 },
    );
  const path = options.pathParts.map(encodeURIComponent).join("/");
  const incomingUrl = new URL(request.url);
  const backendUrl = `${BACKEND_URL}${options.backendPathPrefix}/${path}${incomingUrl.search}`;

  if (MUTATING_METHODS.has(request.method)) {
    const origin = request.headers.get("origin");
    if (
      !isTrustedOrigin(origin, siteOrigins(process.env), selfOrigin(request))
    ) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "CSRF_ORIGIN_BLOCKED",
            message: "Request origin is not allowed.",
          },
        },
        { status: 403 },
      );
    }
  }

  let body: BodyInit | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (
      Number.isFinite(declaredLength) &&
      declaredLength > MAX_PROXY_BODY_BYTES
    )
      return tooLarge();
    // Bodies are small JSON (media is presigned), so read them with a hard cap:
    // a chunked request has no Content-Length to check up front.
    const buffered = await readCapped(request.body, MAX_PROXY_BODY_BYTES);
    if (buffered === null) return tooLarge();
    body = buffered ?? undefined;
  }

  let upstream: Response;
  try {
    const upstreamRequest: RequestInit = {
      method: request.method,
      headers: buildForwardHeaders(request),
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    };
    upstream = await fetch(backendUrl, upstreamRequest);
  } catch (error) {
    const causeMessage =
      error instanceof Error && error.cause instanceof Error
        ? error.cause.message
        : null;
    const message =
      error instanceof Error ? error.message : "Unable to reach backend";
    // L4 fix: never reveal internal backend topology in production error responses.
    const isDev = process.env.NODE_ENV === "development";
    const errorHeaders: Record<string, string> = {};
    if (isDev) errorHeaders["X-Backend-Origin"] = backendOriginHeader();
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return NextResponse.json(
      {
        success: false,
        error: {
          code: timedOut ? "TIMEOUT" : "BACKEND_UNAVAILABLE",
          message: isDev
            ? causeMessage
              ? `${message} (${causeMessage})`
              : message
            : "The service is temporarily unavailable. Please try again.",
        },
      },
      { status: timedOut ? 504 : 502, headers: errorHeaders },
    );
  }

  // 5xx bodies pass through: the API already hides internals in production,
  // and clients need error.code (MAINTENANCE, DB_BUSY) and the requestId.
  const contentType = upstream.headers.get("content-type") || "";

  // Only auth JSON responses must be buffered: they can carry a `refreshToken`
  // in the body that has to be stripped before it reaches the browser. The
  // `/api/v1` firehose never returns a refresh token, so buffering + parsing +
  // re-serializing it on every list/dashboard/task call is pure overhead and
  // `NextResponse.json` discards the upstream `ETag`, killing conditional
  // requests end-to-end. Stream those straight through instead.
  const mustBufferJson =
    options.backendPathPrefix === "/api/auth" &&
    contentType.includes("application/json");

  const response = mustBufferJson
    ? NextResponse.json(
        removeRefreshTokenFromPayload(await upstream.json().catch(() => ({}))),
        {
          status: upstream.status,
          statusText: upstream.statusText,
        },
      )
    : new NextResponse(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
      });

  copyResponseHeaders(upstream.headers, response);
  // L4 fix: only expose internal topology header in development.
  if (process.env.NODE_ENV === "development") {
    response.headers.set("X-Backend-Origin", backendOriginHeader());
  }

  if (options.copyAuthCookies) {
    for (const cookie of getSetCookieHeaders(upstream.headers)) {
      response.headers.append(
        "set-cookie",
        rewriteSetCookieForFrontend(cookie, request),
      );
    }
  }

  return response;
}
