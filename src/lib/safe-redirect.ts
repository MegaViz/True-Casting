/**
 * Validates a post-sign-in `next` target. Only same-origin relative paths are
 * honoured, which prevents open redirects through crafted sign-in links.
 */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/")) return null;
  // "//host" and "/\host" are protocol-relative and would leave the origin.
  if (raw.startsWith("//") || raw.startsWith("/\\")) return null;
  return raw;
}
