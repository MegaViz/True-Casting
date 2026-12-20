/**
 * Company website field: a URL ("studio.in" gets https://) or a social
 * "@handle", which is stored and shown as plain text, never as a link.
 * Must match the mobile `src/lib/website.ts` and the API's updateCompanySchema.
 */
const HANDLE = /^@[A-Za-z0-9._]{2,50}$/;

export const isHandle = (value: string) => HANDLE.test(value.trim());

export function normalizeWebsite(value: string): string {
  const v = value.trim();
  if (!v || v.startsWith("@")) return v;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

/** Null when the value is empty, a valid handle, or a valid web address. */
export function websiteProblem(value: string): string | null {
  const v = normalizeWebsite(value);
  if (!v) return null;
  if (v.startsWith("@"))
    return HANDLE.test(v)
      ? null
      : "A handle has 2 to 50 letters, numbers, dots or underscores after @.";
  return /^https?:\/\/\S+\.\S+/.test(v) && v.length <= 300
    ? null
    : "Enter a website (studio.in) or a handle (@studio).";
}
