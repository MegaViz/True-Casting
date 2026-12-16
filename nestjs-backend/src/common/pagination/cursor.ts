/**
 * Keyset pagination cursors: base64url(JSON) of the last row's sort keys.
 * Opaque to clients; a malformed cursor is a validation error, not a 500.
 */
import { DomainError } from "../../core/errors/domain-error";

export function encodeCursor(
  value: Record<string, string | number | null>,
): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

export function decodeCursor<T extends Record<string, unknown>>(
  cursor: string | undefined,
): T | undefined {
  if (!cursor) return undefined;
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8"),
    );
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
      return parsed as T;
  } catch {
    // fall through
  }
  throw new DomainError("VALIDATION_ERROR", { cursor: "Invalid cursor" });
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Fetch `limit + 1` rows; this trims the extra row and builds the cursor. */
export function toPage<T, R>(
  rows: R[],
  limit: number,
  map: (row: R) => T,
  cursorOf: (row: R) => Record<string, string | number | null>,
): Page<T> {
  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const last = pageRows[pageRows.length - 1];
  return {
    items: pageRows.map(map),
    nextCursor: hasMore && last ? encodeCursor(cursorOf(last)) : null,
  };
}
