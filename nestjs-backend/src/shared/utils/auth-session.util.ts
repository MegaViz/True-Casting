/**
 * Refresh-session issuance and transport.
 *
 * - Web: the raw refresh token lives only in an HttpOnly cookie scoped to
 *   `/api` (G9: reachable from both /api/auth/* and /api/v1/auth/*).
 *   Member web sessions (`WEB`) use `refresh_token` and staff sessions
 *   (`ADMIN`) use `staff_refresh_token` so both can be signed in at once.
 * - Mobile (`X-Client: mobile`, A3): the token is returned in the body and
 *   accepted from the body; no cookie is set.
 * The database stores only the SHA-256. Lifetimes (A10): web 7 d, mobile
 * 60 d, staff 12 h absolute (+30 min idle, enforced on refresh).
 */
import crypto from "node:crypto";
import type { ClientKind, Member } from "@prisma/client";
import { prisma } from "../../config/db.config";
import { envConfig } from "../../config/env.validation";
import { DomainError } from "../../core/errors/domain-error";
import {
  accessTokenTtl,
  createOpaqueToken,
  hashToken,
  signAccessToken,
} from "./auth-token.util";

export const REFRESH_COOKIE_NAME = "refresh_token";
export const STAFF_REFRESH_COOKIE_NAME = "staff_refresh_token";
const REFRESH_COOKIE_PATH = "/api";
/** Path used before G9; cleared on sign-in so browsers do not keep two cookies. */
const LEGACY_COOKIE_PATH = "/api/auth";

export type SessionScope = "member" | "staff";
export type CookieTarget = "WEB" | "ADMIN";

function cookieNameFor(target: CookieTarget): string {
  return target === "ADMIN" ? STAFF_REFRESH_COOKIE_NAME : REFRESH_COOKIE_NAME;
}

export interface CookieSpec {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax" | "strict" | "none";
  domain?: string;
  path: string;
  expires?: Date;
}

/** What the auth service needs from the current HTTP exchange. */
export interface SessionContext {
  ip?: string;
  userAgent?: string;
  clientKind: ClientKind;
  /** Web surface initiating the request, so staff and member cookies stay isolated. */
  sessionScope?: SessionScope;
  appVersion?: string;
  deviceId?: string;
  /** Mobile clients send the refresh token in the body. */
  bodyRefreshToken?: string;
  getCookie(name: string): string | undefined;
  setCookie(name: string, value: string, spec: CookieSpec): void;
  clearCookie(name: string, spec: CookieSpec): void;
}

/**
 * SameSite/Secure policy. Cross-origin deployments (API and web on different
 * sites) need SameSite=None, which browsers only accept together with Secure.
 */
function cookieSecurity(): {
  secure: boolean;
  sameSite: "lax" | "strict" | "none";
} {
  const configured = process.env.COOKIE_SAMESITE?.trim().toLowerCase();
  let originsDiffer = false;
  let frontendHttps = false;
  try {
    if (envConfig.FRONTEND_URL) {
      const frontend = new URL(envConfig.FRONTEND_URL);
      frontendHttps = frontend.protocol === "https:";
      if (envConfig.BACKEND_URL) {
        originsDiffer =
          frontend.origin !== new URL(envConfig.BACKEND_URL).origin;
      }
    }
  } catch {
    // Malformed URLs are rejected by env validation in production.
  }
  let sameSite: "lax" | "strict" | "none" =
    configured === "lax" || configured === "strict" || configured === "none"
      ? configured
      : originsDiffer
        ? "none"
        : "lax";
  const secure =
    envConfig.NODE_ENV === "production" ||
    process.env.FORCE_HTTPS === "true" ||
    frontendHttps;
  if (sameSite === "none" && !secure) sameSite = "lax";
  return { secure: secure || sameSite === "none", sameSite };
}

function cookieSpec(expires?: Date, path = REFRESH_COOKIE_PATH): CookieSpec {
  const domain = process.env.COOKIE_DOMAIN?.trim() || undefined;
  return {
    httpOnly: true,
    ...cookieSecurity(),
    ...(domain ? { domain } : {}),
    path,
    ...(expires ? { expires } : {}),
  };
}

export function clearRefreshCookie(
  ctx: SessionContext,
  target?: CookieTarget,
): void {
  if (ctx.clientKind === "MOBILE") return;
  const resolved: CookieTarget | undefined =
    target ??
    (ctx.sessionScope === "staff"
      ? "ADMIN"
      : ctx.sessionScope === "member"
        ? "WEB"
        : undefined);
  if (resolved) {
    ctx.clearCookie(cookieNameFor(resolved), cookieSpec());
    if (resolved === "WEB") {
      ctx.clearCookie(
        REFRESH_COOKIE_NAME,
        cookieSpec(undefined, LEGACY_COOKIE_PATH),
      );
    }
    return;
  }
  const hasMember = Boolean(ctx.getCookie(REFRESH_COOKIE_NAME)?.trim());
  const hasStaff = Boolean(ctx.getCookie(STAFF_REFRESH_COOKIE_NAME)?.trim());
  if (hasMember || !hasStaff) {
    ctx.clearCookie(REFRESH_COOKIE_NAME, cookieSpec());
    ctx.clearCookie(
      REFRESH_COOKIE_NAME,
      cookieSpec(undefined, LEGACY_COOKIE_PATH),
    );
  }
  if (hasStaff) {
    ctx.clearCookie(STAFF_REFRESH_COOKIE_NAME, cookieSpec());
  }
}

/** Mobile: body only. Web: HttpOnly cookie scoped to the requested surface. */
export function getRefreshTokenFromContext(
  ctx: SessionContext,
): string | undefined {
  let value: string | undefined;
  if (ctx.clientKind === "MOBILE") {
    value = ctx.bodyRefreshToken;
  } else if (ctx.sessionScope === "staff") {
    value = ctx.getCookie(STAFF_REFRESH_COOKIE_NAME);
  } else if (ctx.sessionScope === "member") {
    value = ctx.getCookie(REFRESH_COOKIE_NAME);
  } else {
    value =
      ctx.getCookie(REFRESH_COOKIE_NAME) ??
      ctx.getCookie(STAFF_REFRESH_COOKIE_NAME);
  }
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export interface IssuedSession {
  accessToken: string;
  expiresIn: number;
  family: string;
  /** Present only for mobile clients. */
  refreshToken?: string;
  refreshExpiresAt: Date;
}

type SessionMember = Pick<
  Member,
  "id" | "role" | "accountType" | "sessionVersion"
>;

export function sessionClientKind(
  member: Pick<Member, "role">,
  ctx: SessionContext,
): ClientKind {
  if (member.role !== "member") return "ADMIN";
  return ctx.clientKind === "MOBILE" ? "MOBILE" : "WEB";
}

function refreshTtlSeconds(kind: ClientKind): number {
  if (kind === "ADMIN") return envConfig.STAFF_REFRESH_TTL_SECONDS;
  if (kind === "MOBILE") return envConfig.MOBILE_REFRESH_TTL_SECONDS;
  return envConfig.REFRESH_TOKEN_TTL_SECONDS;
}

export function mintAccessToken(member: SessionMember, family: string) {
  return {
    accessToken: signAccessToken({
      id: member.id,
      role: member.role,
      accountType: member.accountType,
      sessionVersion: member.sessionVersion,
      sessionFamilyId: family,
    }),
    expiresIn: accessTokenTtl(member.role),
  };
}

export interface IssueOptions {
  family?: string;
  /** Carried over on rotation so activity never extends the absolute lifetime. */
  expiresAt?: Date;
  /**
   * Rotation: claim this token (it must still be unrevoked) and link it to the
   * new one, in the same transaction as the insert (S1).
   */
  replaces?: string;
  /**
   * New sign-in: the versions read when the first factor was checked. A reset or
   * 2FA change committing since then refuses the sign-in (S2, S3).
   */
  expected?: { sessionVersion: number; authVersion: number };
}

/**
 * Creates a refresh token (starting a new family unless `family` is given),
 * delivers it (cookie or body) and returns a fresh access token.
 *
 * Everything happens in one transaction that holds a share lock on the member
 * row. Every revoker updates the member first, so either this insert commits
 * first and the revoker then revokes it, or this sees the new state and refuses.
 */
export async function issueSession(
  member: Pick<Member, "id">,
  ctx: SessionContext,
  options?: IssueOptions,
): Promise<IssuedSession> {
  const rawToken = createOpaqueToken();
  const now = new Date();

  const { fresh, kind, family, expiresAt } = await prisma.$transaction(
    // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: lock, checks, claim and insert must share one transaction (S1, S2)
    async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "Member" WHERE id = ${member.id}::uuid FOR SHARE`;
      const row = await tx.member.findUnique({ where: { id: member.id } });
      if (!row || row.status === "DELETED")
        throw new DomainError("SESSION_INVALID");
      if (row.status === "BLOCKED")
        throw new DomainError("ACCOUNT_BLOCKED", { reason: row.statusReason });
      if (
        options?.expected &&
        (row.sessionVersion !== options.expected.sessionVersion ||
          row.authVersion !== options.expected.authVersion)
      )
        throw new DomainError("SESSION_INVALID");

      const kind = sessionClientKind(row, ctx);
      const family = options?.family ?? crypto.randomUUID();
      const expiresAt =
        options?.expiresAt ??
        new Date(Date.now() + refreshTtlSeconds(kind) * 1000);
      if (options?.replaces) {
        const claimed = await tx.refreshToken.updateMany({
          where: { id: options.replaces, revokedAt: null },
          data: { revokedAt: now },
        });
        if (claimed.count !== 1) throw new DomainError("REFRESH_INVALID");
      }
      const created = await tx.refreshToken.create({
        data: {
          tokenHash: hashToken(rawToken),
          memberId: row.id,
          family,
          expiresAt,
          userAgent: ctx.userAgent?.slice(0, 512) ?? null,
          ipAddress: ctx.ip ?? null,
          clientKind: kind,
          deviceId: ctx.deviceId ?? null,
          appVersion: ctx.appVersion ?? null,
          lastUsedAt: now,
        },
        select: { id: true },
      });
      if (options?.replaces) {
        await tx.refreshToken.update({
          where: { id: options.replaces },
          data: { replacedBy: created.id },
        });
      }
      return { fresh: row, kind, family, expiresAt };
    },
  );

  const access = mintAccessToken(fresh, family);
  if (kind === "MOBILE") {
    return {
      ...access,
      family,
      refreshToken: rawToken,
      refreshExpiresAt: expiresAt,
    };
  }
  const cookieName = cookieNameFor(kind === "ADMIN" ? "ADMIN" : "WEB");
  if (!options?.family && kind !== "ADMIN") {
    // A fresh sign-in replaces any cookie still scoped to the pre-G9 path.
    ctx.clearCookie(
      REFRESH_COOKIE_NAME,
      cookieSpec(undefined, LEGACY_COOKIE_PATH),
    );
  }
  ctx.setCookie(cookieName, rawToken, cookieSpec(expiresAt));
  return { ...access, family, refreshExpiresAt: expiresAt };
}

/** Public member shape: never includes secrets, hashes or lockout state. */
export function publicMember(member: Member) {
  return {
    id: member.id,
    username: member.username,
    email: member.email,
    phone: member.phoneE164,
    firstName: member.firstName,
    lastName: member.lastName,
    name:
      [member.firstName, member.lastName].filter(Boolean).join(" ").trim() ||
      member.username,
    role: member.role,
    accountType: member.accountType,
    status: member.status,
    statusReason: member.status === "ACTIVE" ? null : member.statusReason,
    onboardingStep: member.onboardingStep,
    locale: member.locale,
    isActive: member.status === "ACTIVE",
    emailVerified: member.emailVerifiedAt !== null,
    phoneVerified: member.phoneVerifiedAt !== null,
    mfaEnabled: member.mfaEnabledAt !== null,
    mfaMethod: member.mfaMethod ?? (member.mfaEnabledAt ? "TOTP" : null),
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  };
}
