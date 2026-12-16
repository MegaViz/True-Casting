/**
 * Server-rendered strings (notification titles/bodies, email copy, error
 * messages) in en/te/hi. Telugu and Hindi files are filled by the client's
 * translators; any missing key falls back to English.
 */
import { Injectable } from "@nestjs/common";
import type { Locale } from "@prisma/client";
import { project } from "../../config/project";
import en from "./en.json";
import hi from "./hi.json";
import te from "./te.json";

type Dictionary = Record<string, string>;

const DICTIONARIES: Record<Locale, Dictionary> = { en, te, hi };
export const LOCALES: readonly Locale[] = ["en", "te", "hi"];

export type I18nParams = Record<
  string,
  string | number | boolean | null | undefined
>;

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" && (LOCALES as readonly string[]).includes(value)
  );
}

/** Member preference first, then the first supported Accept-Language tag, else en. */
export function resolveLocale(
  preferred?: string | null,
  acceptLanguage?: string,
): Locale {
  if (isLocale(preferred)) return preferred;
  for (const part of (acceptLanguage ?? "").split(",")) {
    const tag = part.split(";")[0]?.trim().toLowerCase().slice(0, 2);
    if (isLocale(tag)) return tag;
  }
  return "en";
}

export function translate(
  key: string,
  params: I18nParams = {},
  locale: Locale = "en",
): string | undefined {
  const template = DICTIONARIES[locale][key] ?? DICTIONARIES.en[key];
  if (template === undefined) return undefined;
  const values: I18nParams = { appName: project.name, ...params };
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = values[name];
    return value === undefined || value === null ? match : String(value);
  });
}

/** Multilingual catalog label with English fallback. */
export function label(labels: unknown, locale: Locale): string {
  const map = (labels ?? {}) as Partial<Record<Locale, string>>;
  return map[locale] || map.en || "";
}

@Injectable()
export class I18nService {
  t(key: string, params: I18nParams = {}, locale: Locale = "en"): string {
    return translate(key, params, locale) ?? key;
  }

  has(key: string): boolean {
    return key in DICTIONARIES.en;
  }
}
