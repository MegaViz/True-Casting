import { isHandle, normalizeWebsite, websiteProblem } from "@/lib/website";

describe("company website", () => {
  it("adds https to a bare domain and keeps handles as typed", () => {
    expect(normalizeWebsite("studio.in")).toBe("https://studio.in");
    expect(normalizeWebsite(" @studio.films ")).toBe("@studio.films");
  });
  it("accepts URLs and handles, refuses the rest", () => {
    expect(websiteProblem("")).toBeNull();
    expect(websiteProblem("@studio_1")).toBeNull();
    expect(websiteProblem("https://studio.in/about")).toBeNull();
    expect(websiteProblem("@a")).not.toBeNull();
    expect(websiteProblem("not a site")).not.toBeNull();
    expect(isHandle("@studio")).toBe(true);
    expect(isHandle("https://x.in")).toBe(false);
  });
});
