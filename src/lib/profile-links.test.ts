import { linkProblem } from "@/lib/profile-links";

describe("linkProblem", () => {
  it("accepts an https website", () => {
    expect(linkProblem("https://example.com/work.pdf")).toBeNull();
  });
  it.each([
    "http://example.com",
    "https://user:pw@example.com",
    "https://127.0.0.1/x",
    "https://localhost/x",
    "not a link",
  ])("refuses %s", (url) => {
    expect(linkProblem(url)).not.toBeNull();
  });
});
