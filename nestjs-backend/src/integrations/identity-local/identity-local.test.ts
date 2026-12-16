import {
  createLocalIdentityValidator,
  gstinCheckDigit,
  verhoeffValid,
} from ".";

const validator = createLocalIdentityValidator();

/** Builds a structurally valid GSTIN with the correct check digit. */
const gstin = (state: string, pan: string, entity = "1") => {
  const first14 = `${state}${pan}${entity}Z`;
  return `${first14}${gstinCheckDigit(first14)}`;
};

describe("GSTIN", () => {
  test("accepts valid GSTINs (checksum computed) in any case and with spacing", () => {
    const value = gstin("36", "AABCU9603R");
    expect(validator.isValidGstin(value)).toBe(true);
    expect(validator.isValidGstin(value.toLowerCase())).toBe(true);
    expect(
      validator.isValidGstin(`${value.slice(0, 5)} ${value.slice(5)}`),
    ).toBe(true);
    expect(validator.gstinStateCode(value)).toBe("36");
  });

  test("rejects a wrong check digit", () => {
    const value = gstin("27", "AAACR5055K");
    const wrong = `${value.slice(0, 14)}${value[14] === "A" ? "B" : "A"}`;
    expect(validator.isValidGstin(wrong)).toBe(false);
  });

  test("rejects bad structure and unknown state codes", () => {
    expect(validator.isValidGstin("36AABCU9603R1Z")).toBe(false);
    expect(validator.isValidGstin("XXAABCU9603R1ZM")).toBe(false);
    expect(validator.isValidGstin(gstin("99", "AABCU9603R"))).toBe(false);
    expect(validator.isValidGstin(gstin("00", "AABCU9603R"))).toBe(false);
    expect(validator.isValidGstin("36AABCU9603R1XM")).toBe(false);
  });
});

describe("PAN and Aadhaar", () => {
  test("PAN format with a valid holder-type letter", () => {
    expect(validator.isValidPan("ABCPE1234F")).toBe(true);
    expect(validator.isValidPan("abcpe1234f")).toBe(true);
    expect(validator.isValidPan("ABCXE1234F")).toBe(false);
    expect(validator.isValidPan("ABCPE12345")).toBe(false);
  });

  test("Aadhaar: 12 digits, not starting with 0/1, Verhoeff checksum", () => {
    // Build a valid number by searching for the right check digit.
    const base = "23456789012";
    const valid = [...Array(10).keys()]
      .map((d) => `${base}${d}`)
      .find(verhoeffValid) as string;
    expect(validator.isValidAadhaar(valid)).toBe(true);
    expect(
      validator.isValidAadhaar(
        `${valid.slice(0, 4)} ${valid.slice(4, 8)} ${valid.slice(8)}`,
      ),
    ).toBe(true);
    const invalid = `${base}${(Number(valid.at(-1)) + 1) % 10}`;
    expect(validator.isValidAadhaar(invalid)).toBe(false);
    expect(validator.isValidAadhaar(`1${valid.slice(1)}`)).toBe(false);
    expect(validator.isValidAadhaar("12345")).toBe(false);
  });
});
