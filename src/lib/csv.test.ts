import { toCsv } from "@/lib/csv";

describe("toCsv", () => {
  test("quotes every cell and doubles quotes", () => {
    expect(
      toCsv([
        ["a", 1],
        ['say "hi"', null],
      ]),
    ).toBe('"a","1"\r\n"say ""hi""",""');
  });

  test.each(["=1+1", "+91", "-x", "@sum", "\tx", "\rx"])(
    "defuses the formula %j",
    (value) => {
      expect(toCsv([[value]])).toBe(`"'${value}"`);
    },
  );

  test("keeps negative numbers as numbers", () => {
    expect(toCsv([[-5]])).toBe('"-5"');
  });
});
