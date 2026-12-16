/**
 * GSTIN format hint for the verification form. Mirrors the web's
 * lib/validation/identity.ts; the API runs the authoritative check.
 */
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function normalizeGstin(value: string): string {
  return value.toUpperCase().replace(/[\s-]/g, '');
}

/** GSTIN check digit (mod-36 weighted sum over the first 14 characters). */
function checkDigit(first14: string): string | null {
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const value = CHARS.indexOf(first14.charAt(i));
    if (value < 0) return null;
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return CHARS.charAt((36 - (sum % 36)) % 36);
}

/** English message (pass through t()) for an invalid GSTIN, or null when it looks right. */
export function gstinProblem(raw: string): string | null {
  const value = normalizeGstin(raw);
  if (value.length !== 15) return 'A GSTIN has 15 characters.';
  if (!GSTIN_PATTERN.test(value)) return 'This does not look like a GSTIN (e.g. 36ABCDE1234F1Z5).';
  const state = Number(value.slice(0, 2));
  if (state < 1 || state > 38) return 'The first two digits must be a valid state code.';
  if (checkDigit(value.slice(0, 14)) !== value.charAt(14))
    return 'The last character does not match. Check for typos.';
  return null;
}
