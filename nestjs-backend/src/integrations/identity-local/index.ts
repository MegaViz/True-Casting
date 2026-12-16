/**
 * Offline identity-number checks: GSTIN format + checksum, PAN format and
 * Aadhaar format + Verhoeff checksum. No network calls.
 */
import type { IdentityFormatValidator } from "../../core/adapters/adapters";

const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_PATTERN = /^[A-Z]{3}[ABCFGHLJPTK][A-Z][0-9]{4}[A-Z]$/;
const PASSPORT_PATTERN = /^[A-Z][0-9]{7}$|^[A-Z0-9]{6,12}$/;

/** GSTIN check digit (mod-36 weighted sum over the first 14 characters). */
export function gstinCheckDigit(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const value = GSTIN_CHARS.indexOf(first14[i]!);
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36]!;
}

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export function verhoeffValid(digits: string): boolean {
  let c = 0;
  const reversed = digits.split("").reverse();
  for (let i = 0; i < reversed.length; i += 1) {
    c = VERHOEFF_D[c]![VERHOEFF_P[i % 8]![Number(reversed[i])]!]!;
  }
  return c === 0;
}

export const normaliseId = (value: string) =>
  value.replace(/[\s-]/g, "").toUpperCase();

export function createLocalIdentityValidator(): IdentityFormatValidator {
  return {
    isValidGstin(raw) {
      const gstin = normaliseId(raw);
      if (!GSTIN_PATTERN.test(gstin)) return false;
      const state = Number(gstin.slice(0, 2));
      if (state < 1 || state > 38) return false;
      return gstinCheckDigit(gstin.slice(0, 14)) === gstin[14];
    },
    isValidPan: (raw) => PAN_PATTERN.test(normaliseId(raw)),
    isValidAadhaar(raw) {
      const digits = normaliseId(raw);
      return /^[2-9][0-9]{11}$/.test(digits) && verhoeffValid(digits);
    },
    isValidPassport: (raw) => PASSPORT_PATTERN.test(normaliseId(raw)),
    gstinStateCode: (raw) => normaliseId(raw).slice(0, 2),
  };
}
