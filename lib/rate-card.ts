import type { DeliverableKind, RateCardEntry } from "@/lib/api/types";

/** The rate card rows both apps show. Must match the mobile `rateCard.ts`. */
export const RATE_CARD_FORM: {
  kind: DeliverableKind;
  label: string;
  unitHint?: string;
}[] = [
  { kind: "IG_REEL", label: "Instagram reel" },
  { kind: "IG_STORY", label: "Story set" },
  { kind: "YT_VIDEO", label: "YouTube integration" },
  { kind: "USAGE_ADDON", label: "Usage add-on", unitHint: "/ month" },
  { kind: "FB_REEL", label: "Facebook reel or post" },
];

/** Stored card → form prices. Older web saves used FB_POST for the Facebook row. */
export function rateCardToForm(
  existing: RateCardEntry[],
): Partial<Record<DeliverableKind, number>> {
  const prices: Partial<Record<DeliverableKind, number>> = {};
  for (const entry of existing) prices[entry.deliverable] = entry.pricePaise;
  prices.FB_REEL ??= prices.FB_POST;
  return Object.fromEntries(
    RATE_CARD_FORM.filter(({ kind }) => prices[kind]).map(({ kind }) => [
      kind,
      prices[kind],
    ]),
  );
}

/** Replaces the form's rows and keeps every entry the form does not show. */
export function mergeRateCard(
  existing: RateCardEntry[],
  form: Partial<Record<DeliverableKind, number | null>>,
): RateCardEntry[] {
  const replaced = new Set<DeliverableKind>([
    ...RATE_CARD_FORM.map(({ kind }) => kind),
    "FB_POST",
  ]);
  const notes = new Map<DeliverableKind, string | undefined>(
    existing.map((e) => [
      e.deliverable === "FB_POST" ? "FB_REEL" : e.deliverable,
      e.note,
    ]),
  );
  const rows = RATE_CARD_FORM.flatMap(({ kind }) => {
    const pricePaise = form[kind];
    const note = notes.get(kind);
    return pricePaise
      ? [{ deliverable: kind, pricePaise, ...(note ? { note } : {}) }]
      : [];
  });
  return [...existing.filter((e) => !replaced.has(e.deliverable)), ...rows];
}
