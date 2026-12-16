/** Colour tokens aligned with the True Casting Spotlight design system. */
export const colors = {
  primary: '#D7263D',
  primaryPressed: '#B81B31',
  primaryBright: '#E83249',
  primaryDisabled: '#EE9CA7',
  primarySoft: '#FDE8EC',
  primarySofter: '#FFF4F6',
  primaryDeep: '#8E1430',

  spotlight: '#F2A93B',
  spotlightSoft: '#FEF3DF',
  spotlightBorder: '#F4D892',
  spotlightInk: '#7A4A00',

  ink: '#16121C',
  inkDeep: '#0B0910',
  inkSoft: '#1E1926',
  inkMuted: '#2C2636',

  background: '#FBF8F4',
  surface: '#FFFFFF',
  surfaceRaised: '#F7F3EE',
  beige: '#EFEAE2',
  beigeSoft: '#F5F1EB',
  track: '#E7E1D8',

  text: '#16121C',
  textSecondary: '#5F5868',
  textMuted: '#888092',
  textPlaceholder: '#9E96A8',
  textOnDark: '#F7F3EF',
  textOnDarkMuted: '#A8A0B2',

  border: '#E9E2D9',
  borderStrong: '#CFC6BB',
  borderDashed: '#D6CEC4',
  divider: '#EFE9E1',

  overlay: 'rgba(16,12,22,0.52)',

  status: {
    applied: { bg: '#E9F2FD', border: '#C8DDF7', text: '#2F6FC0', dot: '#7CA7DF' },
    shortlisted: { bg: '#FFF4DA', border: '#F4D892', text: '#8A5A00', dot: '#E2B84D' },
    selected: { bg: '#E6F6EF', border: '#BFE5D2', text: '#2E8A5E', dot: '#56AC87' },
    declined: { bg: '#FDE8ED', border: '#F6C2CF', text: '#C0163F', dot: '#E67B93' },
    pending: { bg: '#F6ECF5', border: '#E3C9E0', text: '#8A3F7E', dot: '#A07798' },
    neutral: { bg: '#F3EFEA', border: '#E7E1D9', text: '#5F5868', dot: '#9E96A8' },
  },
} as const;

export const gradients = {
  primary: ['#E83249', '#D7263D', '#B81B31'] as const,
  primaryDisabled: ['#F2B1BA', '#EE9CA7'] as const,
  velvet: ['#1E1926', '#16121C', '#0B0910'] as const,
  velvetCrimson: ['#1A1421', '#16121C', '#3A0E1C'] as const,
  spotlightBanner: ['#241C2E', '#16121C'] as const,
} as const;

export type StatusTone = keyof typeof colors.status;
