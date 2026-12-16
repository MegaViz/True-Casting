/**
 * Use for any user-supplied URL rendered as `<a href>`: only http(s) is
 * returned, so `javascript:` and `data:` values cannot become stored XSS.
 */
export function safeHref(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const { protocol } = new URL(raw);
    return protocol === "https:" || protocol === "http:" ? raw : undefined;
  } catch {
    return undefined;
  }
}
