import {
  applyBps,
  computeGst,
  financialYear,
  formatInvoiceNumber,
} from "./gst";

describe("GST", () => {
  test("intra-state splits into CGST + SGST at half the rate each", () => {
    const gst = computeGst(100_000n, 1800, "36", "36");
    expect(gst).toMatchObject({
      cgstPaise: 9_000n,
      sgstPaise: 9_000n,
      igstPaise: 0n,
      totalPaise: 118_000n,
      intraState: true,
    });
  });

  test("inter-state charges IGST at the full rate", () => {
    const gst = computeGst(100_000n, 1800, "36", "37");
    expect(gst).toMatchObject({
      cgstPaise: 0n,
      sgstPaise: 0n,
      igstPaise: 18_000n,
      totalPaise: 118_000n,
      intraState: false,
    });
  });

  test("rounds each tax line half-up independently", () => {
    // 9% of 12345 = 1111.05 → 1111; 18% = 2222.1 → 2222
    expect(computeGst(12_345n, 1800, "36", "36")).toMatchObject({
      cgstPaise: 1_111n,
      sgstPaise: 1_111n,
      totalPaise: 14_567n,
    });
    expect(computeGst(12_345n, 1800, "36", "29").igstPaise).toBe(2_222n);
    // 9% of 50 = 4.5 → 5 (half-up)
    expect(applyBps(50n, 900)).toBe(5n);
    expect(applyBps(49n, 900)).toBe(4n);
  });

  test("total always equals taxable + taxes (database CHECK)", () => {
    for (let taxable = 0n; taxable < 5_000n; taxable += 37n) {
      for (const buyer of ["36", "37"]) {
        const gst = computeGst(taxable, 1800, "36", buyer);
        expect(gst.totalPaise).toBe(
          gst.taxablePaise + gst.cgstPaise + gst.sgstPaise + gst.igstPaise,
        );
      }
    }
  });

  test("refuses negative amounts", () => {
    expect(() => applyBps(-1n, 1800)).toThrow();
  });

  test("financial year runs April to March in IST", () => {
    expect(financialYear(new Date("2026-04-01T00:00:00+05:30"))).toBe(
      "2026-27",
    );
    expect(financialYear(new Date("2027-03-31T23:59:00+05:30"))).toBe(
      "2026-27",
    );
    // 31 March 19:00 UTC is already 1 April in IST.
    expect(financialYear(new Date("2027-03-31T19:00:00Z"))).toBe("2027-28");
    expect(financialYear(new Date("2099-12-01T00:00:00Z"))).toBe("2099-00");
  });

  test("invoice numbers are zero-padded per series", () => {
    expect(formatInvoiceNumber("INV", "2026-27", 123)).toBe(
      "TC/2026-27/000123",
    );
    expect(formatInvoiceNumber("CN", "2026-27", 1)).toBe(
      "TC-CN/2026-27/000001",
    );
  });
});
