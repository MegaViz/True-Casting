import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { Building2, Check, Clapperboard, Plus, UserStar } from '@/components/icons';
import { AppText, ScalePressable } from '@/components/ui';
import { colors, fonts, radius, springs } from '@/theme';

/** Selectable card with art, eyebrow, title and animated check toggle. */
export function RoleCard({
  eyebrow,
  title,
  body,
  art,
  selected,
  onPress,
  single,
}: {
  eyebrow: string;
  title: string;
  body: string;
  art: ReactNode;
  selected: boolean;
  onPress: () => void;
  /** Radio behaviour (one choice) instead of a checkbox. */
  single?: boolean;
}) {
  const reduced = useReducedMotion();
  const checkScale = useSharedValue(selected ? 1 : 0.85);

  useEffect(() => {
    if (reduced) {
      checkScale.value = 1;
      return;
    }
    checkScale.value = selected
      ? withSpring(1.08, springs.snappy)
      : withSpring(0.92, springs.press);
  }, [checkScale, reduced, selected]);

  const toggleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
  }));

  return (
    <ScalePressable
      accessibilityRole={single ? 'radio' : 'checkbox'}
      accessibilityState={single ? { selected } : { checked: selected }}
      onPress={onPress}
      scaleTo={0.98}
      style={[styles.card, selected && styles.cardOn]}>
      {art}
      <View style={{ flex: 1 }}>
        <AppText variant="eyebrow" style={{ fontSize: 10.5 }}>
          {eyebrow}
        </AppText>
        <AppText style={styles.cardTitle}>{title}</AppText>
        <AppText style={styles.cardBody}>{body}</AppText>
      </View>
      <Animated.View style={[styles.toggle, selected && styles.toggleOn, toggleStyle]}>
        {selected ? (
          <Check size={16} color="#FFF" strokeWidth={3} />
        ) : (
          <Plus size={18} color={colors.textMuted} />
        )}
      </Animated.View>
    </ScalePressable>
  );
}

export function InfluencerArt() {
  return (
    <View style={[styles.art, { backgroundColor: colors.primarySoft }]}>
      <View style={styles.bars}>
        {[22, 30, 14].map((h, i) => (
          <View
            key={i}
            style={{ width: 6, height: h, borderRadius: 3, backgroundColor: '#F49AAE' }}
          />
        ))}
      </View>
      <UserStar
        size={34}
        color={colors.primary}
        strokeWidth={1.8}
        style={{ marginLeft: 6, marginTop: -14 }}
      />
    </View>
  );
}

export function CastingArt() {
  return (
    <View style={[styles.art, { backgroundColor: colors.ink }]}>
      <View style={[styles.dotSm, { top: 14, left: 14, backgroundColor: '#FFF' }]} />
      <View style={styles.ringSm} />
      <View style={[styles.dotLg, { bottom: 16, left: 14 }]} />
      <View style={styles.ringXs} />
      <Clapperboard size={34} color="#FFF" strokeWidth={1.8} />
    </View>
  );
}

export function CompanyArt() {
  return (
    <View style={[styles.art, { backgroundColor: colors.beige }]}>
      <View style={[styles.dotSm, { top: 14, right: 14, backgroundColor: colors.primary }]} />
      <View style={[styles.ringXs, { borderColor: '#B9B0A6', bottom: 22, left: 16 }]} />
      <Building2 size={34} color={colors.ink} strokeWidth={1.8} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  cardOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySofter,
  },
  cardTitle: { fontFamily: fonts.displaySemi, fontSize: 18, letterSpacing: -0.2, marginTop: 4 },
  cardBody: { fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 4 },
  toggle: {
    width: 30,
    height: 30,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.beigeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  art: {
    width: 72,
    height: 92,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bars: {
    position: 'absolute',
    bottom: 28,
    left: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
  },
  dotSm: { position: 'absolute', width: 7, height: 7, borderRadius: 4 },
  dotLg: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
  },
  ringSm: {
    position: 'absolute',
    top: 14,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#55555E',
  },
  ringXs: {
    position: 'absolute',
    bottom: 26,
    right: 18,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#55555E',
  },
});
