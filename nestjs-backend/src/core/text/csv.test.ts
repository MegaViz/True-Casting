import { toCsv } from "./csv";

test("quotes cells and defuses formulas", () => {
  expect(
    toCsv([
      ["a", -1],
      ['=HYPERLINK("x")', "+91"],
      ["@a", null],
    ]),
  ).toBe('"a","-1"\r\n"\'=HYPERLINK(""x"")","\'+91"\r\n"\'@a",""');
});
