export const average = (values: number[]): number | null =>
  values.length === 0
    ? null
    : values.reduce((sum, value) => sum + value, 0) / values.length;

/** Average ratio as a percentage with two decimals, at most 100. */
export const percent = (ratios: number[]): number | null => {
  const mean = average(ratios);
  return mean === null ? null : Math.min(100, Math.round(mean * 10_000) / 100);
};
