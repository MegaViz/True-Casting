/** Indian number grouping, ₹ amounts from paise and IST dates (§5.6). */
import i18n from '@/i18n';

const IST = 'Asia/Kolkata';

function locale() {
  const lang = i18n.language;
  return lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
}

/** 1234567 → "12,34,567". */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value);
}

/** Paise → "₹28,000". */
export function rupees(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return '—';
  return `₹${formatNumber(Math.round(paise / 100))}`;
}

/** Paise → "₹20K", "₹1.2L" (compact, for cards). */
export function rupeesCompact(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return '—';
  const value = paise / 100;
  if (value >= 100_000) return `₹${trim(value / 100_000)}L`;
  if (value >= 1000) return `₹${trim(value / 1000)}K`;
  return `₹${formatNumber(value)}`;
}

function trim(n: number) {
  return n >= 10 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, '');
}

/** "₹20K–₹35K" or a single value. */
export function rupeeRange(min: number | null | undefined, max: number | null | undefined) {
  if (min != null && max != null && min !== max)
    return `${rupeesCompact(min)}–${rupeesCompact(max)}`;
  return rupeesCompact(min ?? max ?? null);
}

export function rupeeRangeFull(min: number | null | undefined, max: number | null | undefined) {
  if (min != null && max != null && min !== max) return `${rupees(min)}–${rupees(max)}`;
  return rupees(min ?? max ?? null);
}

/** Followers → "128K", "1.2M". */
export function compactCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  if (value >= 1_000_000) return `${trim(value / 1_000_000)}M`;
  if (value >= 1000) return `${trim(value / 1000)}K`;
  return String(value);
}

/** Whole rupees typed by the person → paise (null for empty/invalid). */
export function toPaise(text: string): number | null {
  const digits = text.replace(/[^\d]/g, '');
  if (!digits) return null;
  return Number(digits) * 100;
}

/** Paise → editable whole-rupee text. */
export function paiseToInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return '';
  return formatNumber(Math.round(paise / 100));
}

const parse = (iso: string | Date) => (iso instanceof Date ? iso : new Date(iso));

/** "4 Jul". */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(locale(), {
    day: 'numeric',
    month: 'short',
    timeZone: IST,
  }).format(parse(iso));
}

/** "4 Jul 2026". */
export function longDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(locale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: IST,
  }).format(parse(iso));
}

/** "10:42". */
export function timeOfDay(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: IST,
  }).format(parse(iso));
}

/** "4 Jul · 11:20 AM". */
export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const time = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: IST,
  })
    .format(parse(iso))
    .toUpperCase();
  return `${shortDate(iso)} · ${time}`;
}

export function istDay(date: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(date);
}

/** Whole IST days until a date (negative once it has passed). */
export function daysLeft(iso: string, now = new Date()): number {
  return Math.round((Date.parse(istDay(parse(iso))) - Date.parse(istDay(now))) / 86_400_000);
}

/** Chat list stamp: "10:42", "Yesterday" or "4 Jul". */
export function relativeStamp(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return '';
  const date = parse(iso);
  const today = istDay(now);
  if (istDay(date) === today) return timeOfDay(iso);
  const yesterday = new Date(now.getTime() - 86_400_000);
  if (istDay(date) === istDay(yesterday)) return i18n.t('Yesterday');
  return shortDate(iso);
}

/** Date range "8–22 Jul" (same month) or "28 Jun – 4 Jul". */
export function dateRange(start: string | null | undefined, end: string | null | undefined) {
  if (!start && !end) return '';
  if (!start || !end) return shortDate(start ?? end);
  const a = parse(start);
  const b = parse(end);
  const sameMonth =
    new Intl.DateTimeFormat('en-CA', { timeZone: IST, month: '2-digit', year: 'numeric' }).format(
      a
    ) ===
    new Intl.DateTimeFormat('en-CA', { timeZone: IST, month: '2-digit', year: 'numeric' }).format(
      b
    );
  if (sameMonth) {
    const day = new Intl.DateTimeFormat(locale(), { day: 'numeric', timeZone: IST }).format(a);
    return `${day}–${shortDate(end)}`;
  }
  return `${shortDate(start)} – ${shortDate(end)}`;
}

/** 84000 → "1:24". Null when the length is unknown. */
export function duration(ms: number | null | undefined): string | null {
  if (!ms) return null;
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Greeting by IST hour. */
export function greeting(now = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: IST }).format(now)
  );
  if (hour < 12) return i18n.t('Good morning');
  if (hour < 17) return i18n.t('Good afternoon');
  return i18n.t('Good evening');
}

/** Age in whole years from YYYY-MM-DD (IST). */
export function ageFromDob(dob: string, now = new Date()): number {
  const [y, m, d] = dob.split('-').map(Number);
  const [ny, nm, nd] = istDay(now).split('-').map(Number);
  if (!y || !m || !d || !ny || !nm || !nd) return 0;
  let age = ny - y;
  if (nm < m || (nm === m && nd < d)) age -= 1;
  return age;
}
