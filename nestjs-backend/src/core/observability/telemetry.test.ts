import { scrubMessage } from "./telemetry.service";

describe("scrubMessage", () => {
  test("removes personal data and volatile values", () => {
    const text = scrubMessage(
      'Send to ravi@x.in at +91 98480 22222 failed for 0198c2f0-aaaa-7bbb-8ccc-1234567890ab "Asha Rao" https://b2.test/x?sig=1',
    );
    for (const secret of ["ravi", "98480", "0198c2f0", "Asha", "sig="])
      expect(text).not.toContain(secret);
    expect(text).toContain("failed for <id>");
  });

  test("keeps only the cause of a multi-line database error", () => {
    expect(
      scrubMessage(
        "\nInvalid `prisma.member.create()` invocation:\n{ data: { email: secret } }\n\nUnique constraint failed",
      ),
    ).toBe("Unique constraint failed");
  });

  test("groups messages that differ only in values", () => {
    expect(scrubMessage("Timeout after 3000 ms")).toBe(
      scrubMessage("Timeout after 45000 ms"),
    );
  });
});
