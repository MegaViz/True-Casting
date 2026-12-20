/**
 * Client-side format hints for Indian business identifiers. The API runs the
 * authoritative checks; these only give early feedback in forms.
 */

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function normalizeGstin(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, "");
}

/** GSTIN check digit (mod-36 weighted sum over the first 14 characters). */
export function gstinCheckDigit(first14: string): string | null {
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const value = CHARS.indexOf(first14[i]);
    if (value < 0) return null;
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36];
}

export type GstinProblem = "length" | "format" | "checksum" | "state";

export function gstinProblem(raw: string): GstinProblem | null {
  const value = normalizeGstin(raw);
  if (value.length !== 15) return "length";
  if (!GSTIN_PATTERN.test(value)) return "format";
  const state = Number(value.slice(0, 2));
  if (state < 1 || state > 38) return "state";
  if (gstinCheckDigit(value.slice(0, 14)) !== value[14]) return "checksum";
  return null;
}

export const GSTIN_MESSAGES: Record<GstinProblem, string> = {
  length: "A GSTIN has 15 characters.",
  format: "This does not look like a GSTIN (e.g. 36ABCDE1234F1Z5).",
  state: "The first two digits must be a valid state code.",
  checksum: "The last character does not match. Check for typos.",
};

const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

export function isPanFormat(value: string): boolean {
  return PAN_PATTERN.test(value.toUpperCase().trim());
}
