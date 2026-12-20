import i18n from '@/i18n';
import { istDay, longDate } from '@/lib/format';

/** "Today", "Yesterday" or the date, in IST. */
export function dayLabel(iso: string, now = new Date()): string {
  const day = istDay(new Date(iso));
  if (day === istDay(now)) return i18n.t('Today');
  if (day === istDay(new Date(now.getTime() - 86_400_000))) return i18n.t('Yesterday');
  return longDate(iso);
}

/**
 * Keys of the rows that start a day. `rows` is newest first (inverted list),
 * so the separator belongs on the oldest message of each day.
 */
export function dayStarts(rows: { key: string; createdAt: string }[]): Set<string> {
  const starts = new Set<string>();
  rows.forEach((row, i) => {
    const older = rows[i + 1];
    if (!older || istDay(new Date(older.createdAt)) !== istDay(new Date(row.createdAt)))
      starts.add(row.key);
  });
  return starts;
}
