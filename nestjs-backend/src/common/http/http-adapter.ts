/**
 * The only HTTP-platform-specific helpers (Fastify request/reply), plus the
 * request facts the rest of the app relies on: the real client IP (BFF-signed
 * when present), the client kind (web / mobile) and app version.
 */
import "@fastify/cookie";
import crypto from "node:crypto";
import net from "node:net";
import type { ClientKind } from "@prisma/client";
import type { FastifyReply, FastifyRequest } from "fastify";
import { envConfig } from "../../config/env.validation";
import type {
  SessionContext,
  SessionScope,
} from "../../shared/utils/auth-session.util";
import type { AuthUser } from "../auth/auth-user";

export type HttpRequest = FastifyRequest & {
  user?: AuthUser;
  /** Client IP proven by the BFF signature (overrides req.ip). */
  trustedClientIp?: string;
  rawBody?: Buffer;
};
export type HttpReply = FastifyReply;

const BFF_MAX_SKEW_MS = 60_000;

const header = (req: FastifyRequest, name: string): string | undefined => {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
};

/**
 * G7: the web BFF forwards the browser's IP as
 *   X-TC-Client-IP, X-TC-Ts (ms), X-TC-Sig = hex(HMAC(BFF_SHARED_SECRET, "ip|ts")).
 * A valid signature within ±60 s makes that IP the client IP for rate limits and logs.
 */
export function verifyBffClientIp(
  req: FastifyRequest,
  now = Date.now(),
): string | undefined {
  const secret = envConfig.BFF_SHARED_SECRET;
  const ip = header(req, "x-tc-client-ip");
  const ts = header(req, "x-tc-ts");
  const sig = header(req, "x-tc-sig");
  if (!secret || !ip || !ts || !sig) return undefined;
  if (!net.isIP(ip) || !/^\d{10,16}$/.test(ts) || !/^[a-f0-9]{64}$/.test(sig))
    return undefined;
  if (Math.abs(now - Number(ts)) > BFF_MAX_SKEW_MS) return undefined;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ip}|${ts}`)
    .digest();
  return crypto.timingSafeEqual(expected, Buffer.from(sig, "hex"))
    ? ip
    : undefined;
}

export const clientIp = (req: HttpRequest): string =>
  req.trustedClientIp ?? req.ip ?? "unknown";

export function clientKind(req: FastifyRequest): ClientKind {
  return header(req, "x-client")?.toLowerCase() === "mobile" ? "MOBILE" : "WEB";
}

export function appVersion(req: FastifyRequest): string | undefined {
  const value = header(req, "x-app-version");
  return value && /^[0-9A-Za-z.+-]{1,32}$/.test(value) ? value : undefined;
}

export function hasCookies(req: FastifyRequest): boolean {
  return Boolean(req.headers.cookie?.trim());
}

/** What the auth trail records about a request. */
export const eventContext = (req: HttpRequest) => ({
  ip: clientIp(req),
  userAgent: req.headers["user-agent"],
  clientKind: clientKind(req),
});

export function sessionScope(req: FastifyRequest): SessionScope | undefined {
  const value = header(req, "x-session-scope")?.trim().toLowerCase();
  if (value === "staff" || value === "member") return value;
  return undefined;
}

export function toSessionContext(
  req: HttpRequest,
  reply: HttpReply,
  extra: { deviceId?: string; refreshToken?: string } = {},
): SessionContext {
  return {
    ip: clientIp(req),
    userAgent: req.headers["user-agent"],
    clientKind: clientKind(req),
    sessionScope: sessionScope(req),
    appVersion: appVersion(req),
    deviceId: extra.deviceId,
    bodyRefreshToken: extra.refreshToken,
    getCookie: (name) => req.cookies?.[name],
    setCookie: (name, value, spec) => {
      reply.setCookie(name, value, spec);
    },
    clearCookie: (name, spec) => {
      reply.clearCookie(name, spec);
    },
  };
}

export function sendJson(reply: HttpReply, status: number, body: unknown) {
  return reply.status(status).send(body);
}

export function setResponseHeader(
  reply: HttpReply,
  name: string,
  value: string | number,
) {
  reply.header(name, value);
}
