import { isSocialPostUrl } from "./social-links";

describe("isSocialPostUrl", () => {
  it.each([
    "https://www.instagram.com/reel/abc/",
    "https://youtu.be/xyz",
    "https://m.youtube.com/watch?v=1",
    "https://fb.watch/abc",
  ])("accepts %s", (url) => {
    expect(isSocialPostUrl(url)).toBe(true);
  });

  it.each([
    "http://instagram.com/reel/abc",
    "https://evil.com/instagram.com",
    "https://instagram.com.evil.com/x",
    "not a url",
  ])("rejects %s", (url) => {
    expect(isSocialPostUrl(url)).toBe(false);
  });
});
