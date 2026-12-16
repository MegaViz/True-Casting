/** Pure helpers for the admin charts (days are YYYY-MM-DD in IST). */

export interface MetricRow {
  day: string;
  dimension: string | null;
  value: number;
}

const DAY = 86_400_000;
const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

export const addDays = (day: string, days: number) => iso(ms(day) + days * DAY);

export const dayCount = (from: string, to: string) =>
  Math.round((ms(to) - ms(from)) / DAY) + 1;

/** The equally long period that ends the day before `from`. */
export function previousPeriod(from: string, to: string) {
  const length = dayCount(from, to);
  return { from: addDays(from, -length), to: addDays(from, -1) };
}

export function sum(
  rows: MetricRow[],
  from: string,
  to: string,
  dimension?: string,
): number {
  return rows.reduce(
    (total, row) =>
      row.day >= from &&
      row.day <= to &&
      (dimension === undefined || row.dimension === dimension)
        ? total + row.value
        : total,
    0,
  );
}

/** Percentage change, or null when there is nothing to compare with. */
export function change(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function changeLabel(current: number, previous: number): string {
  const value = change(current, previous);
  if (value === null) return current > 0 ? "New this period" : "No change";
  return `${value > 0 ? "+" : ""}${value}% on previous period`;
}

/** Splits the range into `count` consecutive periods, oldest first. */
export function buckets(
  rows: MetricRow[],
  from: string,
  to: string,
  count: number,
  dimension?: string,
) {
  const total = dayCount(from, to);
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(from, Math.floor((i * total) / count));
    const end = addDays(from, Math.floor(((i + 1) * total) / count) - 1);
    return { label: start, end, value: sum(rows, start, end, dimension) };
  }).filter((bucket) => bucket.end >= bucket.label);
}

export function daily(
  rows: MetricRow[],
  from: string,
  to: string,
  dimension?: string,
) {
  return buckets(rows, from, to, dayCount(from, to), dimension);
}

/** Last bucket against the one before, and the bucket with the largest share. */
export function periodSignals(
  periods: { label: string; end: string; value: number }[],
) {
  const last = periods.at(-1);
  const before = periods.at(-2);
  const total = periods.reduce((a, p) => a + p.value, 0);
  const best = periods.reduce<(typeof periods)[number] | null>(
    (top, p) => (p.value > (top?.value ?? 0) ? p : top),
    null,
  );
  return {
    growth: last && before ? changeLabel(last.value, before.value) : null,
    best:
      best && total > 0
        ? { ...best, share: Math.round((best.value / total) * 100) }
        : null,
  };
}
