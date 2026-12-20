import { describe, expect, it } from "@jest/globals";
import { safeHref } from "@/lib/safe-href";

describe("safeHref", () => {
  it("passes http(s) URLs through", () => {
    expect(safeHref("https://brand.in/a")).toBe("https://brand.in/a");
    expect(safeHref("http://brand.in")).toBe("http://brand.in");
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "data:text/html,x",
    "/relative",
    "not a url",
    "",
    null,
    undefined,
  ])("refuses %s", (value) => {
    expect(safeHref(value)).toBeUndefined();
  });
});
