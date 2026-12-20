import { docLabel, verificationRef } from "@/lib/verification";

describe("verification labels", () => {
  it("builds the VRF reference", () => {
    expect(verificationRef("3f2a9c1b-0000-4000-8000-000000000000")).toBe(
      "VRF-3F2A9C1B",
    );
  });
  it("hides the dots when a document has no number", () => {
    expect(docLabel("AADHAAR", "1234")).toBe("Aadhaar ••1234");
    expect(docLabel("BIRTH_CERTIFICATE", null)).toBe("Birth certificate");
  });
});
