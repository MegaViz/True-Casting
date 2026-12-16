/** Filter buckets shared by the applicant and talent filters (same as mobile). */

export interface Bucket {
  value: string;
  label: string;
  min?: number;
  max?: number;
}

export const FOLLOWER_BUCKETS: Bucket[] = [
  { value: "10k", label: "10K–50K", min: 10_000, max: 50_000 },
  { value: "50k", label: "50K–100K", min: 50_000, max: 100_000 },
  { value: "100k", label: "100K+", min: 100_000 },
];

export const AGE_BUCKETS: Bucket[] = [
  { value: "18", label: "18–24", min: 18, max: 24 },
  { value: "25", label: "25–34", min: 25, max: 34 },
  { value: "35", label: "35+", min: 35 },
];

/** Paise. */
export const RATE_BUCKETS: Bucket[] = [
  { value: "u10", label: "Under ₹10K", max: 1_000_000 },
  { value: "10", label: "₹10K–₹25K", min: 1_000_000, max: 2_500_000 },
  { value: "25", label: "₹25K+", min: 2_500_000 },
];

export const ENGAGEMENT_BUCKETS: Bucket[] = [
  { value: "2", label: "2%+", min: 2 },
  { value: "4", label: "4%+", min: 4 },
  { value: "6", label: "6%+", min: 6 },
];

export const bucketOf = (buckets: Bucket[], value: string) =>
  buckets.find((b) => b.value === value);
