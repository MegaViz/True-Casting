import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { colors, fonts } from '@/theme';

type Variant =
  | 'hero' // 34 display heavy
  | 'h1' // 28 display heavy
  | 'h2' // 22 display bold
  | 'h3' // 18 display bold
  | 'title' // 17 inter semibold
  | 'body' // 15 inter regular
  | 'bodyMedium'
  | 'small' // 13
  | 'caption' // 12
  | 'eyebrow' // 11 uppercase tracked
  | 'label'; // 14 semibold label

interface Props extends TextProps {
  variant?: Variant;
  color?: string;
  align?: TextStyle['textAlign'];
  weight?: keyof typeof fonts;
}

export function AppText({ variant = 'body', color, align, weight, style, ...rest }: Props) {
  return (
    <Text
      {...rest}
      style={[
        styles.base,
        styles[variant],
        color ? { color } : null,
        align ? { textAlign: align } : null,
        weight ? { fontFamily: fonts[weight] } : null,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  base: { color: colors.text, fontFamily: fonts.regular },
  hero: { fontFamily: fonts.displayBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  h1: { fontFamily: fonts.displayBold, fontSize: 23, lineHeight: 29, letterSpacing: -0.4 },
  h2: { fontFamily: fonts.displaySemi, fontSize: 19, lineHeight: 25, letterSpacing: -0.3 },
  h3: { fontFamily: fonts.displaySemi, fontSize: 16.5, lineHeight: 22, letterSpacing: -0.2 },
  title: { fontFamily: fonts.semibold, fontSize: 15.5, lineHeight: 21 },
  body: { fontSize: 14.5, lineHeight: 21 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  caption: { fontSize: 12, lineHeight: 16, color: colors.textMuted },
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.primary,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.textSecondary,
  },
});
