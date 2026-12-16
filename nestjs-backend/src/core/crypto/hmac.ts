/**
 * Keyed hashes with the server pepper (HMAC_PEPPER): OTP codes, ID-number
 * duplicate detection and similar values that must be comparable but never
 * stored in the clear.
 */
import crypto from "node:crypto";
import { envConfig } from "../../config/env.validation";

export function hmac(value: string, purpose = "default"): string {
  return crypto
    .createHmac("sha256", envConfig.HMAC_PEPPER)
    .update(`${purpose}\u0000${value}`)
    .digest("hex");
}

/** Constant-time comparison of two hex digests (false on length mismatch). */
export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/** Uniform 6-digit numeric code from a CSPRNG. */
export const randomNumericCode = (digits = 6): string =>
  crypto
    .randomInt(0, 10 ** digits)
    .toString()
    .padStart(digits, "0");

export const sha256Hex = (value: string | Buffer): string =>
  crypto.createHash("sha256").update(value).digest("hex");
