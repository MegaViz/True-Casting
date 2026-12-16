export type Bucket = { label: string; min?: number; max?: number };

export const AGE: Bucket[] = [
  { label: '18–24', min: 18, max: 24 },
  { label: '25–34', min: 25, max: 34 },
  { label: '35+', min: 35 },
];

export const FOLLOWERS: Bucket[] = [
  { label: '10K–50K', min: 10_000, max: 50_000 },
  { label: '50K–100K', min: 50_000, max: 100_000 },
  { label: '100K+', min: 100_000 },
];

/** Rates are paise in the API. */
export const RATE: Bucket[] = [
  { label: 'Under ₹10K', max: 1_000_000 },
  { label: '₹10K–₹25K', min: 1_000_000, max: 2_500_000 },
  { label: '₹25K+', min: 2_500_000 },
];
