/** "50K–250K", "50K+" or "Up to 250K". */
const short = (n: number) =>
  n >= 1_000_000
    ? `${+(n / 1_000_000).toFixed(1)}M`
    : n >= 1000
      ? `${+(n / 1000).toFixed(1)}K`
      : String(n);

export function followerRange(
  min: number | null | undefined,
  max: number | null | undefined,
): string {
  if (min != null && max != null) return `${short(min)}–${short(max)}`;
  if (min != null) return `${short(min)}+`;
  if (max != null) return `Up to ${short(max)}`;
  return "Any";
}
