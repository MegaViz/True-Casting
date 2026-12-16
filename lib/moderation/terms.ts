/**
 * Client preview of offensive-term matching (admin test box). The server's
 * moderation worker is authoritative; this mirrors its three match modes.
 */
import type { OffensiveTerm } from "@/lib/api/types";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function termMatches(
  term: Pick<OffensiveTerm, "term" | "match">,
  text: string,
): boolean {
  try {
    if (term.match === "REGEX") return new RegExp(term.term, "iu").test(text);
    if (term.match === "SUBSTRING")
      return text.toLowerCase().includes(term.term.toLowerCase());
    return new RegExp(
      `(^|[^\\p{L}\\p{N}])${escapeRegex(term.term)}($|[^\\p{L}\\p{N}])`,
      "iu",
    ).test(text);
  } catch {
    return false;
  }
}
