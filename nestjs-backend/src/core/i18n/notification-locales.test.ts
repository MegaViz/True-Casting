import en from "./en.json";
import hi from "./hi.json";
import te from "./te.json";

describe("notification and email locale coverage", () => {
  const placeholders = (value: string) =>
    [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

  it.each([
    ["te", te],
    ["hi", hi],
  ] as const)(
    "provides every English key and preserves substitutions in %s",
    (_locale, dictionary) => {
      const localized: Record<string, string> = dictionary;
      for (const [key, value] of Object.entries(en)) {
        expect(localized[key]).toBeDefined();
        expect(placeholders(localized[key])).toEqual(placeholders(value));
      }
    },
  );
});
