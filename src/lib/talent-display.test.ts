import {
  responseLabel,
  socialProfileUrl,
  updatedLabel,
} from "@/lib/talent-display";

describe("talent display helpers", () => {
  it("builds a profile link from a handle", () => {
    expect(socialProfileUrl("INSTAGRAM", "@sana", null)).toBe(
      "https://www.instagram.com/sana",
    );
    expect(socialProfileUrl("YOUTUBE", "sana", null)).toBe(
      "https://www.youtube.com/@sana",
    );
    expect(socialProfileUrl("FACEBOOK", "x", "https://fb.com/x")).toBe(
      "https://fb.com/x",
    );
  });
  it("buckets reply times", () => {
    expect(responseLabel(null)).toBeNull();
    expect(responseLabel(30)).toBe("< 1h");
    expect(responseLabel(150)).toBe("< 3h");
    expect(responseLabel(2000)).toBe("2 days");
  });
  it("says how long ago the rate card changed", () => {
    const now = Date.parse("2026-11-29T12:00:00Z");
    expect(updatedLabel("2026-11-23T10:00:00Z", now)).toBe(
      "Updated 6 days ago",
    );
    expect(updatedLabel("2026-11-29T01:00:00Z", now)).toBe("Updated today");
    expect(updatedLabel(null, now)).toBeNull();
  });
});
