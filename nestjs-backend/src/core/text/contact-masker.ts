/**
 * Contact masking for chat messages and free-text fields (bios, pitches,
 * listing descriptions). docs/BACKEND_ARCHITECTURE.md §4.8.
 *
 * Pipeline: Unicode NFKC → strip zero-width/format characters → detect
 * emails → links → handles/contact intents → phone numbers. Phone detection
 * maps Telugu (౦–౯) and Devanagari (०–९) digits, emoji keycaps and number
 * words (English, Telugu, Hindi, "double/triple" prefixes) before grouping
 * digit runs, so spaced, dotted and spelled-out numbers are caught while
 * prices ("₹15,000") and dates ("12/05/2026") are left alone.
 */

export const MASKS = {
  number: "[number hidden]",
  email: "[email hidden]",
  link: "[link hidden]",
  handle: "[handle hidden]",
} as const;

export interface MaskResult {
  text: string;
  hits: number;
  changed: boolean;
}

const ZERO_WIDTH = /[­᠎​-‏‪-‮⁠-⁤﻿]/g;

export function normaliseText(input: string): string {
  return input.normalize("NFKC").replace(ZERO_WIDTH, "");
}

// --------------------------------------------------------------- emails
const TLDS = "com|in|net|org|co|io|me|info|biz|xyz|app|dev|edu|gov|ai|us|uk";
const AT = String.raw`(?:\s*@\s*|\s*\(\s*at\s*\)\s*|\s*\[\s*at\s*\]\s*|\s*\{\s*at\s*\}\s*|\s+at\s+)`;
const DOT = String.raw`(?:\s*\.\s*|\s*\(\s*dot\s*\)\s*|\s*\[\s*dot\s*\]\s*|\s+dot\s+)`;
const LOCAL = String.raw`[a-z0-9_%+-]+(?:${DOT}[a-z0-9_%+-]+)*`;
const EMAIL_PATTERNS = [
  /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi,
  new RegExp(
    String.raw`\b${LOCAL}${AT}[a-z0-9-]{2,}(?:${DOT}(?:${TLDS}))+\b`,
    "gi",
  ),
  /\b[a-z0-9._%+-]{3,}\s*(?:@|at(?:\s+the\s+rate(?:\s+of)?)?)\s*(?:gmail|yahoo|hotmail|outlook|rediffmail|icloud|proton)\b(?:\s*(?:\.|dot)\s*[a-z]{2,3})?/gi,
];

// --------------------------------------------------------------- links
const LINK_PATTERNS = [
  /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi,
  /\b(?:bit\.ly|tinyurl\.com|wa\.me|t\.me|goo\.gl|linktr\.ee|youtu\.be|instagram\.com|fb\.me|telegram\.me|chat\.whatsapp\.com)(?:\/[^\s<>"']*)?/gi,
  new RegExp(
    String.raw`\b[a-z0-9-]{2,}(?:\.[a-z0-9-]{2,})*\.(?:${TLDS}|ly|gl|link|tv|to|gg|ee|site|online|store|shop)\b(?:\/[^\s<>"']*)?`,
    "gi",
  ),
];

// --------------------------------------------------------------- handles and intents
const PLATFORMS = String.raw`(?:whats\s?app|insta(?:gram)?|ig|telegram|tg|snap(?:chat)?|fb|facebook|signal|wa)`;
const HANDLE_PATTERNS = [
  new RegExp(
    String.raw`\b(?:dm|message|msg|text|call|ping|reach|contact|add|follow|find)\s+(?:me|us)\s+(?:on|at|via|in)\s+${PLATFORMS}\b`,
    "gi",
  ),
  new RegExp(
    String.raw`\b${PLATFORMS}\s*(?:id|handle|username|user|no\.?|number|account|acc)?\s*(?:is|:|-|=|@)\s*@?[a-z0-9_.]{2,30}`,
    "gi",
  ),
  new RegExp(
    String.raw`\b${PLATFORMS}\s+(?:id|handle|username)\s+@?[a-z0-9_.]{2,30}`,
    "gi",
  ),
  /(?<![\w.@])@[a-z0-9_](?:[a-z0-9_.]{1,28}[a-z0-9_])?\b/gi,
];

// --------------------------------------------------------------- phone numbers
const NATIVE_DIGIT_BASES = [
  0x0c66 /* Telugu */, 0x0966 /* Devanagari */, 0x0ce6 /* Kannada */,
  0x0be6 /* Tamil */,
];

function mapNativeDigits(text: string): string {
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0)!;
    const base = NATIVE_DIGIT_BASES.find((b) => code >= b && code <= b + 9);
    out += base === undefined ? char : String(code - base);
  }
  return out;
}

const NUMBER_WORDS: Record<string, string> = {
  zero: "0",
  oh: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  // Telugu
  సున్నా: "0",
  ఒకటి: "1",
  రెండు: "2",
  మూడు: "3",
  నాలుగు: "4",
  ఐదు: "5",
  ఆరు: "6",
  ఏడు: "7",
  ఎనిమిది: "8",
  తొమ్మిది: "9",
  // Hindi
  शून्य: "0",
  एक: "1",
  दो: "2",
  तीन: "3",
  चार: "4",
  पांच: "5",
  पाँच: "5",
  छह: "6",
  छः: "6",
  सात: "7",
  आठ: "8",
  नौ: "9",
  // Transliterated Hindi / Telugu (only counted inside a run of number units)
  shunya: "0",
  ek: "1",
  teen: "3",
  char: "4",
  paanch: "5",
  panch: "5",
  chhe: "6",
  saat: "7",
  aath: "8",
  nau: "9",
  sunna: "0",
  okati: "1",
  rendu: "2",
  moodu: "3",
  naalugu: "4",
  aidu: "5",
  aaru: "6",
  edu: "7",
  enimidi: "8",
  tommidi: "9",
};
const MULTIPLIERS: Record<string, number> = { double: 2, triple: 3, డబుల్: 2 };

const WORD_ALTERNATION = Object.keys(NUMBER_WORDS)
  .sort((a, b) => b.length - a.length)
  .join("|");
const WORD_UNIT = new RegExp(
  String.raw`(?<![\p{L}\p{M}])(?:(double|triple|డబుల్)\s+)?(${WORD_ALTERNATION}|\d)(?![\p{L}\p{M}])`,
  "giu",
);

interface DigitUnit {
  start: number;
  end: number;
  digits: string;
  word: boolean;
}

const SEPARATORS = /^[\s\-.()/_*+,~|⃣️]*$/;
const DATE_LIKE = /^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/;

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: phone-run heuristics are kept together so the corpus tests read against one function
function digitUnits(text: string): DigitUnit[] {
  const units: DigitUnit[] = [];
  // ASCII digits after mapping native numerals (one code unit per digit).
  const mapped = mapNativeDigits(text);
  for (let i = 0; i < mapped.length; i += 1) {
    if (mapped[i]! >= "0" && mapped[i]! <= "9") {
      units.push({ start: i, end: i + 1, digits: mapped[i]!, word: false });
    }
  }
  for (const match of text.matchAll(WORD_UNIT)) {
    const word = match[2]!.toLowerCase();
    if (/^\d$/.test(word)) {
      // "double 9": replace the plain digit unit with its multiplied form.
      if (!match[1]) continue;
      const times = MULTIPLIERS[match[1].toLowerCase()] ?? 1;
      const digitIndex = match.index! + match[0].length - 1;
      const existing = units.findIndex(
        (unit) => unit.start === digitIndex && !unit.word,
      );
      if (existing >= 0) units.splice(existing, 1);
      units.push({
        start: match.index!,
        end: match.index! + match[0].length,
        digits: word.repeat(times),
        word: true,
      });
      continue;
    }
    const digit = NUMBER_WORDS[word];
    if (!digit) continue;
    const times = match[1] ? (MULTIPLIERS[match[1].toLowerCase()] ?? 1) : 1;
    units.push({
      start: match.index!,
      end: match.index! + match[0].length,
      digits: digit.repeat(times),
      word: true,
    });
  }
  return units.sort((a, b) => a.start - b.start);
}

function looksLikePrice(text: string, start: number, end: number): boolean {
  const before = text.slice(Math.max(0, start - 6), start).toLowerCase();
  const after = text.slice(end, end + 8).toLowerCase();
  return (
    /(?:₹|rs\.?|inr|\$)\s*$/.test(before) ||
    /^\s*(?:\/-|rs|rupees|inr|lakh|lac|k\b|crore|cr\b)/.test(after)
  );
}

function maskPhones(text: string): { text: string; hits: number } {
  const units = digitUnits(text);
  const spans: { start: number; end: number }[] = [];
  let group: DigitUnit[] = [];

  const flush = () => {
    if (group.length === 0) return;
    const start = group[0]!.start;
    const end = group[group.length - 1]!.end;
    const digits = group.map((unit) => unit.digits).join("");
    const raw = text.slice(start, end);
    const hasWord = group.some((unit) => unit.word);
    const allWords = group.every((unit) => unit.word);
    // Spelled-out runs only count when they are mostly words (avoids "one 2 three" noise).
    const suspicious =
      digits.length >= 10 ||
      (digits.length >= 8 &&
        !DATE_LIKE.test(raw.replace(/\s/g, "")) &&
        !looksLikePrice(text, start, end)) ||
      (hasWord && allWords && digits.length >= 6);
    if (suspicious) {
      const plus = start > 0 && text[start - 1] === "+" ? 1 : 0;
      // Swallow trailing emoji-keycap marks so no "️⃣" residue is left behind.
      let tail = end;
      while (tail < text.length && /[️⃣]/.test(text[tail]!)) tail += 1;
      spans.push({ start: start - plus, end: tail });
    }
    group = [];
  };

  for (const unit of units) {
    const previous = group[group.length - 1];
    if (previous) {
      if (unit.start < previous.end) continue; // overlapping word/digit match
      const gap = text.slice(previous.end, unit.start);
      if (gap.length > 4 || !SEPARATORS.test(gap)) flush();
    }
    group.push(unit);
  }
  flush();

  let out = text;
  for (const span of spans.reverse()) {
    out = `${out.slice(0, span.start)}${MASKS.number}${out.slice(span.end)}`;
  }
  return { text: out, hits: spans.length };
}

function replaceAll(
  text: string,
  patterns: RegExp[],
  mask: string,
): { text: string; hits: number } {
  let hits = 0;
  let out = text;
  for (const pattern of patterns) {
    out = out.replace(pattern, (match) => {
      // Never re-mask an existing placeholder.
      if (match.startsWith("[") && match.endsWith("hidden]")) return match;
      hits += 1;
      return mask;
    });
  }
  return { text: out, hits };
}

/** Masks contact details; `changed` tells callers to keep the encrypted original. */
export function maskContacts(input: string): MaskResult {
  let text = normaliseText(input);
  let hits = 0;
  for (const [patterns, mask] of [
    [EMAIL_PATTERNS, MASKS.email],
    [LINK_PATTERNS, MASKS.link],
    [HANDLE_PATTERNS, MASKS.handle],
  ] as const) {
    const result = replaceAll(text, [...patterns], mask);
    text = result.text;
    hits += result.hits;
  }
  const phones = maskPhones(text);
  text = phones.text;
  hits += phones.hits;
  return { text, hits, changed: hits > 0 };
}

/** Convenience for optional free-text fields. */
export function maskOptional(
  value: string | null | undefined,
): string | null | undefined {
  return value ? maskContacts(value).text : value;
}
