/**
 * Pure 2FA rules (context/plans/auth-security.md 4.5, 4.7, 5-4.5). No I/O, so they are unit tested.
 */
import crypto from "node:crypto";

export type MfaMethodName = "EMAIL" | "TOTP";

/** Old API processes set no `mfaMethod`; a stored authenticator secret then means TOTP (T10). */
export const mfaMethodOf = (member: {
  mfaMethod?: MfaMethodName | null;
  mfaTotpSecretEnc?: string | null;
  mfaEnabledAt?: Date | null;
}): MfaMethodName | null => {
  if (member.mfaMethod) return member.mfaMethod;
  return member.mfaTotpSecretEnc && member.mfaEnabledAt ? "TOTP" : null;
};

export interface SecurityPolicy {
  superAdminMfaRequired: boolean;
}

export const DEFAULT_SECURITY_POLICY: SecurityPolicy = {
  superAdminMfaRequired: false,
};

/**
 * Whether a staff member still has to enrol. The environment variable is a
 * floor (all staff); the panel can tighten it for Super Admins, never loosen it.
 * Super Admins must use an authenticator app, so EMAIL does not count for them (D1).
 */
export function staffMfaState(
  user: { role: string; mfaMethod: MfaMethodName | null },
  policy: SecurityPolicy,
  envRequired: boolean,
): "ok" | "enrol" {
  const isSuperAdmin = user.role === "Admin";
  const required =
    envRequired || (isSuperAdmin && policy.superAdminMfaRequired);
  if (!required) return "ok";
  if (user.mfaMethod === "TOTP") return "ok";
  if (user.mfaMethod === "EMAIL" && !isSuperAdmin) return "ok";
  return "enrol";
}

/** Methods a member may choose. Super Admins: authenticator only (D1). */
export const allowedMethods = (role: string): MfaMethodName[] =>
  role === "Admin" ? ["TOTP"] : ["TOTP", "EMAIL"];

/** Policy that forbids turning 2FA off. */
export const isMfaMandatory = (
  user: { role: string },
  policy: SecurityPolicy,
  envRequired: boolean,
): boolean => {
  if (user.role === "member") return false;
  return envRequired || (user.role === "Admin" && policy.superAdminMfaRequired);
};

export const FAILURES_BEFORE_LOCK = 10;
const LOCK_MINUTES = [15, 60, 240, 1_440] as const;
export const MAX_LOCK_LEVEL = LOCK_MINUTES.length - 1;

/** Lock length for the member's current level (the level before this lock). */
export const lockMinutes = (level: number): number =>
  LOCK_MINUTES[Math.min(Math.max(level, 0), MAX_LOCK_LEVEL)] ?? 1_440;

/** `v••••@g••••.com` : enough to recognise the mailbox, not enough to learn it. */
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  const dot = domain.lastIndexOf(".");
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  return `${local.slice(0, 1)}••••@${host.slice(0, 1)}••••${tld}`;
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** 16 base32 characters (80 bits), shown as `XXXX-XXXX-XXXX-XXXX`. */
export function newRecoveryCode(): string {
  const bytes = crypto.randomBytes(16);
  let raw = "";
  for (const byte of bytes) {
    raw += BASE32[byte & 31];
    if (raw.length === 16) break;
  }
  return formatRecoveryCode(raw);
}

export const formatRecoveryCode = (raw: string): string =>
  (raw.match(/.{1,4}/g) ?? []).join("-");

/** Accepts dashes, spaces and lower case, so what the user typed hashes like what we issued. */
export const normaliseRecoveryCode = (input: string): string =>
  input.replace(/[\s-]/g, "").toUpperCase();

/** Legacy staff codes (`ABCDE-12345`) are short hex; new ones are 16 base32 characters. */
export const isNewRecoveryFormat = (input: string): boolean =>
  /^[A-Z2-7]{16}$/.test(normaliseRecoveryCode(input));
