import { useWindowDimensions, type ViewStyle } from 'react-native';

export { colors, gradients } from '@/theme/colors';
export type { StatusTone } from '@/theme/colors';
export { durations, easings, springs } from '@/theme/motion';
export { fonts, fontAssets } from '@/theme/typography';

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  gutter: 16,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 14,
  xl: 18,
  xxl: 22,
  pill: 999,
} as const;

export const shadows = {
  /** Flat hairline elevation: cards and inputs rely on borders and tonal surfaces rather than drop shadows. */
  card: {} as ViewStyle,
  raised: {
    shadowColor: '#16121C',
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  } as ViewStyle,
  primary: {} as ViewStyle,
  spotlight: {} as ViewStyle,
};

const BASE_WIDTH = 390;

/** Scales a size to the current screen width, clamped so text never gets extreme. */
export function useScale() {
  const { width } = useWindowDimensions();
  const factor = Math.min(Math.max(width / BASE_WIDTH, 0.9), 1.08);
  return (size: number) => Math.round(size * factor);
}
