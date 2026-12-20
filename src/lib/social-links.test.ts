import {
  buildSocialUrl,
  detectSocialPlatform,
  isSocialLink,
  isSocialPostUrl,
  socialHandleFromUrl,
} from "@/lib/social-links";

describe("social-links helpers", () => {
  it("validates Instagram, YouTube, and Facebook post URLs", () => {
    expect(isSocialPostUrl("https://www.instagram.com/reel/abc")).toBe(true);
    expect(isSocialPostUrl("https://youtu.be/xyz")).toBe(true);
    expect(isSocialPostUrl("https://fb.watch/123")).toBe(true);
    expect(isSocialPostUrl("http://instagram.com/reel/abc")).toBe(false);
    expect(isSocialPostUrl("https://example.com/video")).toBe(false);
  });

  it("detects extended social platforms from URLs and labels", () => {
    expect(detectSocialPlatform("https://x.com/always_svk")).toBe("X");
    expect(detectSocialPlatform("https://twitter.com/always_svk")).toBe("X");
    expect(detectSocialPlatform("https://www.linkedin.com/in/vijay")).toBe(
      "LINKEDIN",
    );
    expect(detectSocialPlatform("https://www.tiktok.com/@creator")).toBe(
      "TIKTOK",
    );
    expect(detectSocialPlatform("https://www.threads.net/@creator")).toBe(
      "THREADS",
    );
    expect(detectSocialPlatform("https://www.behance.net/studio")).toBe(
      "BEHANCE",
    );
    expect(detectSocialPlatform("https://myportfolio.dev", "LinkedIn")).toBe(
      "LINKEDIN",
    );
    expect(detectSocialPlatform("https://myportfolio.dev", "Website")).toBe(
      "OTHER",
    );
  });

  it("identifies whether a TalentLink is a social link", () => {
    expect(isSocialLink("https://www.linkedin.com/in/vijay", "LinkedIn")).toBe(
      true,
    );
    expect(isSocialLink("https://mywebsite.com/deck.pdf", "Portfolio")).toBe(
      false,
    );
  });

  it("normalizes handles and full URLs for extra platforms", () => {
    expect(buildSocialUrl("X", "@always_svk")).toBe("https://x.com/always_svk");
    expect(buildSocialUrl("LINKEDIN", "vijay-kumar")).toBe(
      "https://www.linkedin.com/in/vijay-kumar",
    );
    expect(buildSocialUrl("LINKEDIN", "https://linkedin.com/in/custom")).toBe(
      "https://linkedin.com/in/custom",
    );
    expect(buildSocialUrl("TIKTOK", "creator")).toBe(
      "https://www.tiktok.com/@creator",
    );
  });

  it("extracts readable handles from profile URLs", () => {
    expect(socialHandleFromUrl("https://www.linkedin.com/in/vijay-kumar")).toBe(
      "@vijay-kumar",
    );
    expect(socialHandleFromUrl("https://x.com/always_svk")).toBe("@always_svk");
    expect(socialHandleFromUrl("https://www.tiktok.com/@creator")).toBe(
      "@creator",
    );
  });
});
