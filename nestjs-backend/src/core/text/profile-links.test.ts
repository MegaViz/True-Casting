import {
  defaultLinkLabel,
  isProfileLink,
  profileLinkType,
} from "./profile-links";

describe("profile links", () => {
  test.each([
    "https://example.com/me",
    "https://www.youtube.com/watch?v=1",
    "https://cdn.example.co.in/book.PDF",
  ])("accepts %s", (url) => expect(isProfileLink(url)).toBe(true));

  test.each([
    "http://example.com",
    "javascript:alert(1)",
    "https://user:pass@example.com",
    "https://127.0.0.1/x",
    "https://2130706433/x",
    "https://[::1]/x",
    "https://localhost/x",
    "https://localhost./x",
    "https://app.localhost/x",
    "https://intranet/x",
    "not a url",
  ])("refuses %s", (url) => expect(isProfileLink(url)).toBe(false));

  test("types and default labels", () => {
    expect(profileLinkType("https://example.com/a.pdf")).toBe("PDF");
    expect(profileLinkType("https://youtu.be/x")).toBe("SHOWREEL");
    expect(profileLinkType("https://player.vimeo.com/x")).toBe("SHOWREEL");
    expect(profileLinkType("https://notyoutube.com/x")).toBe("PORTFOLIO");
    expect(defaultLinkLabel("https://m.youtube.com/x")).toBe(
      "YouTube portfolio",
    );
    expect(defaultLinkLabel("https://example.com")).toBe("Portfolio link");
  });
});
