/**
 * The reset token travels in the URL fragment (`#token=...`): a fragment never
 * reaches server logs or Referer. The old `?token=` form is still read for one
 * release. The fragment wins when both are present.
 */
export function readResetToken(hash: string, search: string): string | null {
  const fromHash = new URLSearchParams(hash.replace(/^#/, "")).get("token");
  const fromQuery = new URLSearchParams(search).get("token");
  return fromHash || fromQuery || null;
}
