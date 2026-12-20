/** "1 credit for applicants · 2–3 credits for direct outreach", from the pricing settings. */
export function unlockPricingLine(
  catalog:
    | {
        unlockCost?: number;
        outreachCostLow?: number;
        outreachCostHigh?: number;
      }
    | undefined,
): string {
  const unit = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;
  const applicant = catalog?.unlockCost ?? 1;
  const low = catalog?.outreachCostLow ?? 2;
  const high = catalog?.outreachCostHigh ?? 3;
  const outreach = low === high ? unit(low) : `${low}–${high} credits`;
  return `${unit(applicant)} for applicants · ${outreach} for direct outreach`;
}
