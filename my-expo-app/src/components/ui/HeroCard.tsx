import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import type { LucideIcon } from '@/components/icons';
import { AppText, FadeInView } from '@/components/ui';
import { colors, fonts, gradients, radius, useScale } from '@/theme';

/** Dark Velvet Night hero card with Premiere Red icon tile and Spotlight ring accents. */
export function HeroCard({
  icon: Icon,
  eyebrow,
  title,
  subtitle,
  number,
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  subtitle?: string;
  /** Large faded step number, "01".."07". */
  number?: string;
}) {
  const s = useScale();
  return (
    <FadeInView distance={8} style={styles.wrap}>
      <LinearGradient
        colors={gradients.velvetCrimson}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}>
        <View style={styles.ring} />
        <View style={styles.goldAccent} />
        {number ? <AppText style={[styles.number, { fontSize: s(42) }]}>{number}</AppText> : null}
        <View style={styles.heroIcon}>
          <Icon size={20} color="#FFF" strokeWidth={2} />
        </View>
        <AppText variant="eyebrow" style={{ marginTop: 12 }}>
          {eyebrow}
        </AppText>
        <AppText style={[styles.heroTitle, { fontSize: s(24), lineHeight: s(29) }]}>
          {title}
        </AppText>
        {subtitle ? <AppText style={styles.heroSub}>{subtitle}</AppText> : null}
      </LinearGradient>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.xl,
  },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: 18,
    paddingBottom: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  ring: {
    position: 'absolute',
    right: -50,
    top: -60,
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 24,
    borderColor: 'rgba(215,38,61,0.2)',
  },
  goldAccent: {
    position: 'absolute',
    right: 26,
    bottom: -24,
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(242,169,59,0.07)',
  },
  number: {
    position: 'absolute',
    right: 16,
    top: 8,
    fontFamily: fonts.displayBold,
    color: 'rgba(255,255,255,0.1)',
    letterSpacing: -1,
  },
  heroIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primary,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontFamily: fonts.displayBold, color: '#F7F3EF', letterSpacing: -0.4, marginTop: 4 },
  heroSub: { color: colors.textOnDarkMuted, fontSize: 13.5, lineHeight: 19, marginTop: 6 },
});
