/**
 * Static fallback list of languages spoken, ordered with Hindi, Telugu, and Tamil
 * on top, matching `lib/india-languages.ts` and `nestjs-backend/src/scripts/reference-data.ts`.
 */

export interface StaticCatalogLanguage {
  code: string;
  label: string;
}

const PRIORITY_LANGUAGE_CODES = ['hi', 'te', 'ta'] as const;

export const STATIC_INDIA_LANGUAGES: StaticCatalogLanguage[] = [
  { code: 'hi', label: 'Hindi' },
  { code: 'te', label: 'Telugu' },
  { code: 'ta', label: 'Tamil' },
  { code: 'en', label: 'English' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'mr', label: 'Marathi' },
  { code: 'bn', label: 'Bengali' },
  { code: 'ur', label: 'Urdu' },
];

/**
 * Returns backend languages when present (with Hindi, Telugu, and Tamil ordered
 * first) or falls back to the hardcoded language list when empty.
 */
export function resolveIndiaLanguages(
  languages: readonly StaticCatalogLanguage[]
): StaticCatalogLanguage[] {
  const source = languages.length > 0 ? languages : STATIC_INDIA_LANGUAGES;
  const priorityRank = new Map<string, number>(
    PRIORITY_LANGUAGE_CODES.map((code, index) => [code, index])
  );
  return [...source].sort((a, b) => {
    const rankA = priorityRank.get(a.code) ?? PRIORITY_LANGUAGE_CODES.length;
    const rankB = priorityRank.get(b.code) ?? PRIORITY_LANGUAGE_CODES.length;
    return rankA - rankB;
  });
}
