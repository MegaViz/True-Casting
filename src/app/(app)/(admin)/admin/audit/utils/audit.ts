/** Helpers for rendering audit-log before/after snapshots. */

/** Top-level keys whose values differ between before and after. */
export function changedKeys(before: unknown, after: unknown): string[] {
  const a = (before && typeof before === "object" ? before : {}) as Record<
    string,
    unknown
  >;
  const b = (after && typeof after === "object" ? after : {}) as Record<
    string,
    unknown
  >;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]),
  );
}
