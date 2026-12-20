import {
  resolveIndiaLanguages,
  STATIC_INDIA_LANGUAGES,
} from "@/lib/india-languages";

describe("india-languages static fallback", () => {
  it("puts Hindi, Telugu, and Tamil at the top of the static list", () => {
    expect(STATIC_INDIA_LANGUAGES.slice(0, 3).map((l) => l.code)).toEqual([
      "hi",
      "te",
      "ta",
    ]);
  });

  it("falls back to static languages when backend languages are empty", () => {
    expect(resolveIndiaLanguages([]).map((l) => l.code)).toEqual(
      STATIC_INDIA_LANGUAGES.map((l) => l.code),
    );
  });

  it("sorts Hindi, Telugu, and Tamil first when backend returns a different order", () => {
    const ordered = resolveIndiaLanguages([
      { code: "en", label: "English" },
      { code: "ta", label: "Tamil" },
      { code: "kn", label: "Kannada" },
      { code: "te", label: "Telugu" },
      { code: "hi", label: "Hindi" },
    ]);
    expect(ordered.map((l) => l.code)).toEqual(["hi", "te", "ta", "en", "kn"]);
  });
});
