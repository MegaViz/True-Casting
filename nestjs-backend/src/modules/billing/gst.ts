/**
 * GST maths in integer paise (pure, unit tested).
 *  - intra-state (buyer state = seller state): CGST + SGST, each rate/2
 *  - inter-state: IGST at the full rate
 * Each tax line is rounded half-up independently.
 */
export interface GstBreakdown {
  taxablePaise: bigint;
  cgstPaise: bigint;
  sgstPaise: bigint;
  igstPaise: bigint;
  totalPaise: bigint;
  intraState: boolean;
}

/** round_half_up(amount * bps / 10000) for non-negative amounts. */
export function applyBps(amount: bigint, bps: number): bigint {
  if (amount < 0n) throw new Error("Amounts must be non-negative");
  return (amount * BigInt(bps) + 5_000n) / 10_000n;
}

export function computeGst(
  taxablePaise: bigint,
  rateBps: number,
  sellerState: string,
  buyerState: string,
): GstBreakdown {
  const intraState = sellerState === buyerState;
  const cgst = intraState ? applyBps(taxablePaise, rateBps / 2) : 0n;
  const sgst = intraState ? applyBps(taxablePaise, rateBps / 2) : 0n;
  const igst = intraState ? 0n : applyBps(taxablePaise, rateBps);
  return {
    taxablePaise,
    cgstPaise: cgst,
    sgstPaise: sgst,
    igstPaise: igst,
    totalPaise: taxablePaise + cgst + sgst + igst,
    intraState,
  };
}

/** Indian financial year (April–March, IST) as "2026-27". */
export function financialYear(at: Date = new Date()): string {
  const ist = new Date(at.getTime() + 330 * 60_000);
  const startYear =
    ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

export const formatInvoiceNumber = (
  series: "INV" | "CN",
  fy: string,
  sequence: number,
) =>
  `${series === "INV" ? "TC" : "TC-CN"}/${fy}/${String(sequence).padStart(6, "0")}`;

export const rupees = (paise: bigint | number) =>
  (Number(paise) / 100).toFixed(2);
