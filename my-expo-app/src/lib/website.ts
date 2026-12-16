const HANDLE = /^@[A-Za-z0-9._]{2,50}$/;

export function normalizeWebsite(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('@')) return trimmed;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** Null when the value is empty, a valid handle, or a valid web address (mirrors lib/website.ts). */
export function websiteProblem(value: string): string | null {
  const v = normalizeWebsite(value);
  if (!v) return null;
  if (v.startsWith('@'))
    return HANDLE.test(v)
      ? null
      : 'A handle has 2 to 50 letters, numbers, dots or underscores after @.';
  return /^https?:\/\/\S+\.\S+/i.test(v) && v.length <= 300
    ? null
    : 'Enter a website (studio.in) or a handle (@studio).';
}

export function validWebsite(value: string): boolean {
  return websiteProblem(value) === null;
}
