/**
 * Token primitives: signed access JWTs plus opaque random tokens (refresh,
 * email verification, password reset, invites) only ever stored as SHA-256.
 *
 * Access-token claims (A9): sub, sid (refresh family), sv (sessionVersion),
 * role, acct (account type). No email or phone in tokens. The `kid` header
 * names the signing key so JWT_ACCESS_SECRET can rotate with
 * JWT_ACCESS_SECRET_PREVIOUS accepted for verification (G20).
 */
import crypto from "node:crypto";
import type { AccountType, MemberRole } from "@prisma/client";
import jwt from "jsonwebtoken";
import { envConfig } from "../../config/env.validation";

const ISSUER = envConfig.JWT_ISSUER;
const AUDIENCE = envConfig.JWT_AUDIENCE;

const keyId = (secret: string) =>
  crypto.createHash("sha256").update(secret).digest("hex").slice(0, 12);

const KEYS = new Map<string, string>([
  [keyId(envConfig.JWT_ACCESS_SECRET), envConfig.JWT_ACCESS_SECRET],
]);
if (envConfig.JWT_ACCESS_SECRET_PREVIOUS) {
  KEYS.set(
    keyId(envConfig.JWT_ACCESS_SECRET_PREVIOUS),
    envConfig.JWT_ACCESS_SECRET_PREVIOUS,
  );
}
const CURRENT_KID = keyId(envConfig.JWT_ACCESS_SECRET);

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  sv: number;
  role: MemberRole;
  acct: AccountType | null;
}

export interface AccessTokenSubject {
  id: string;
  role: MemberRole;
  accountType: AccountType | null;
  sessionVersion: number;
  sessionFamilyId: string;
}

export const accessTokenTtl = (role: MemberRole): number =>
  role === "member"
    ? envConfig.ACCESS_TOKEN_TTL_SECONDS
    : envConfig.STAFF_ACCESS_TOKEN_TTL_SECONDS;

export function signAccessToken(subject: AccessTokenSubject): string {
  const payload: AccessTokenPayload = {
    sub: subject.id,
    sid: subject.sessionFamilyId,
    sv: subject.sessionVersion,
    role: subject.role,
    acct: subject.accountType,
  };
  return jwt.sign(payload, envConfig.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    expiresIn: accessTokenTtl(subject.role),
    issuer: ISSUER,
    audience: AUDIENCE,
    keyid: CURRENT_KID,
  });
}

function verifyWith(token: string, secret: string): Record<string, unknown> {
  return jwt.verify(token, secret, {
    algorithms: ["HS256"],
    issuer: ISSUER,
    audience: AUDIENCE,
  }) as Record<string, unknown>;
}

/**
 * Verifies signature, expiry, issuer and audience. Accepts the previous claim
 * shape (`sessionVersion`, `email`) for one release so live tokens survive
 * the deploy.
 */
export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.decode(token, { complete: true });
  const kid =
    decoded && typeof decoded === "object" ? decoded.header.kid : undefined;
  const candidates = kid
    ? [KEYS.get(kid)].filter((k): k is string => Boolean(k))
    : [...KEYS.values()];
  if (candidates.length === 0) throw new Error("Unknown signing key");

  let payload: Record<string, unknown> | undefined;
  let lastError: unknown;
  for (const secret of candidates) {
    try {
      payload = verifyWith(token, secret);
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!payload) throw lastError;

  const sv =
    typeof payload.sv === "number" ? payload.sv : payload.sessionVersion;
  if (
    typeof payload.sub !== "string" ||
    typeof payload.sid !== "string" ||
    typeof sv !== "number" ||
    typeof payload.role !== "string"
  ) {
    throw new Error("Invalid access token");
  }
  return {
    sub: payload.sub,
    sid: payload.sid,
    sv,
    role: payload.role as MemberRole,
    acct: (payload.acct as AccountType | undefined) ?? null,
  };
}

/** Opaque 256-bit URL-safe token. The raw value is returned once and never stored. */
export function createOpaqueToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/** SHA-256 at rest: a database leak does not expose usable tokens. */
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
