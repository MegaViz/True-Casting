import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/auth/session';
import { ShieldAlert } from '@/components/icons';
import { ScalePressable } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import { colors, fonts, shadows } from '@/theme';

/** Suspended members can read but not change anything (PRD §5); shown on every screen. */
export function AccountStatusBanner() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const user = useSession((s) => s.user);
  if (user?.status !== 'SUSPENDED') return null;
  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(220)}
      style={[styles.host, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <ScalePressable
        accessibilityRole="button"
        accessibilityHint={t('Write to support or appeal')}
        onPress={() => router.push('/support' as Href)}
        scaleTo={0.985}
        style={styles.wrap}>
        <ShieldAlert size={18} color="#FFF" />
        <AppText style={styles.text}>
          {user.statusReason
            ? t('Account suspended: {{reason}}. You can view but not make changes.', {
                reason: user.statusReason,
              })
            : t(
                'Your account is suspended. You can view but not make changes. Tap to write to support or appeal.'
              )}
        </AppText>
      </ScalePressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.primaryDeep,
    ...shadows.raised,
  },
  wrap: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 11,
  },
  text: { color: '#FFF', flex: 1, fontSize: 13, fontFamily: fonts.medium },
});
