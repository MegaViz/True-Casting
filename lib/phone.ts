import {
  AsYouType,
  type CountryCode,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from "libphonenumber-js";

export interface CountryOption {
  code: CountryCode;
  name: string;
  dialCode: string;
  flag: string;
}

const PINNED_COUNTRIES: readonly CountryCode[] = [
  "IN",
  "US",
  "GB",
  "AE",
  "SG",
  "AU",
  "CA",
];

const FALLBACK_NAMES: Partial<Record<CountryCode, string>> = {
  IN: "India",
  US: "United States",
  GB: "United Kingdom",
  AE: "United Arab Emirates",
  SG: "Singapore",
  AU: "Australia",
  CA: "Canada",
};

function regionName(code: CountryCode): string {
  try {
    if (
      typeof Intl !== "undefined" &&
      typeof Intl.DisplayNames === "function"
    ) {
      const display = new Intl.DisplayNames(["en"], { type: "region" });
      return display.of(code) ?? FALLBACK_NAMES[code] ?? code;
    }
  } catch {
    // Fallback for environments without Intl.DisplayNames region support
  }
  return FALLBACK_NAMES[code] ?? code;
}

export function countryFlag(code: CountryCode): string {
  return code
    .toUpperCase()
    .replace(/./g, (char) =>
      String.fromCodePoint(0x1f1e6 + char.charCodeAt(0) - 65),
    );
}

let cachedCountries: CountryOption[] | null = null;

export function getCountryOptions(): readonly CountryOption[] {
  if (cachedCountries) return cachedCountries;
  const pinnedOrder = new Map(PINNED_COUNTRIES.map((c, i) => [c, i]));
  const items = getCountries().map((code) => ({
    code,
    name: regionName(code),
    dialCode: `+${getCountryCallingCode(code)}`,
    flag: countryFlag(code),
  }));
  items.sort((a, b) => {
    const pa = pinnedOrder.get(a.code);
    const pb = pinnedOrder.get(b.code);
    if (pa !== undefined && pb !== undefined) return pa - pb;
    if (pa !== undefined) return -1;
    if (pb !== undefined) return 1;
    return a.name.localeCompare(b.name);
  });
  cachedCountries = items;
  return cachedCountries;
}

export function getCountryOption(code: CountryCode): CountryOption {
  return (
    getCountryOptions().find((c) => c.code === code) ?? {
      code: "IN",
      name: "India",
      dialCode: "+91",
      flag: countryFlag("IN"),
    }
  );
}

/**
 * Strips non-digits and handles pasted international/leading-0 prefixes
 * for the selected country (especially India +91 / 0XXXXXXXXXX).
 */
export function sanitizeNationalDigits(
  raw: string,
  country: CountryCode,
): { digits: string; detectedCountry?: CountryCode } {
  const trimmed = raw.trim();
  if (trimmed.startsWith("+")) {
    const parsed = parsePhoneNumberFromString(trimmed);
    if (parsed?.country && parsed.nationalNumber) {
      const national = parsed.nationalNumber.replace(/\D/g, "");
      return {
        digits:
          parsed.country === "IN"
            ? national.slice(0, 10)
            : national.slice(0, 15),
        detectedCountry: parsed.country,
      };
    }
  }

  let digits = raw.replace(/\D/g, "");
  if (country === "IN") {
    if (digits.length === 12 && digits.startsWith("91")) {
      digits = digits.slice(2);
    } else if (digits.length === 11 && digits.startsWith("0")) {
      digits = digits.slice(1);
    }
    return { digits: digits.slice(0, 10) };
  }

  const dial = getCountryCallingCode(country);
  if (digits.length > dial.length + 6 && digits.startsWith(dial)) {
    digits = digits.slice(dial.length);
  }
  return { digits: digits.slice(0, 15) };
}

/** Formats national digits for display: India uses 5+5 groups (`98765 43210`). */
export function formatNationalPhone(
  digits: string,
  country: CountryCode,
): string {
  const clean = digits.replace(/\D/g, "");
  if (!clean) return "";
  if (country === "IN") {
    const capped = clean.slice(0, 10);
    return capped.length > 5
      ? `${capped.slice(0, 5)} ${capped.slice(5)}`
      : capped;
  }
  return new AsYouType(country).input(clean);
}

const INDIA_MOBILE_REGEX = /^[6-9]\d{9}$/;

/** Returns an inline error message if invalid, or `null` when valid. */
export function validatePhone(
  digits: string,
  country: CountryCode,
): string | null {
  const clean = digits.replace(/\D/g, "");
  if (!clean) return "Enter your mobile number.";

  if (country === "IN") {
    if (/^[0-5]/.test(clean)) {
      return "Indian mobile numbers must start with 6, 7, 8, or 9.";
    }
    if (!INDIA_MOBILE_REGEX.test(clean)) {
      return "Enter a valid 10-digit Indian mobile number.";
    }
    return null;
  }

  const parsed = parsePhoneNumberFromString(clean, country);
  if (!parsed || !parsed.isValid()) {
    const info = getCountryOption(country);
    return `Enter a valid phone number for ${info.name}.`;
  }
  return null;
}

/** Converts national digits + country to E.164 (e.g. `+919876543210`). */
export function toE164Phone(digits: string, country: CountryCode): string {
  const clean = digits.replace(/\D/g, "");
  if (country === "IN") {
    return `+91${clean.slice(-10)}`;
  }
  const parsed = parsePhoneNumberFromString(clean, country);
  if (parsed?.number) return parsed.number;
  return `+${getCountryCallingCode(country)}${clean}`;
}
