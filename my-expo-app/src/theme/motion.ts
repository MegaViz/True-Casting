import { Easing } from 'react-native-reanimated';

/**
 * Spotlight motion tokens: fast, tactile, exponential-deceleration physics
 * without rubbery bounce. All timings are tuned for 60/120Hz Reanimated UI threads.
 */
export const springs = {
  /** Instant button / card press-in and release. */
  press: { damping: 20, stiffness: 420, mass: 0.7 },
  /** Segmented pill, switch knob, tab expansion, chip checks. */
  snappy: { damping: 24, stiffness: 320, mass: 0.8 },
  /** Bottom sheets, modal cards, swipe snap-back. */
  sheet: { damping: 28, stiffness: 280, mass: 0.9 },
  /** Focal hero entrances & collage fan-in. */
  gentle: { damping: 22, stiffness: 180, mass: 1 },
} as const;

export const durations = {
  instant: 110,
  fast: 160,
  normal: 240,
  slow: 360,
  focal: 520,
} as const;

export const easings = {
  /** Exponential ease-out for confident arrivals. */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** Crisp symmetric easing for continuous loops. */
  inOut: Easing.bezier(0.45, 0, 0.55, 1),
} as const;
