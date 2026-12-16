import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WifiOff } from '@/components/icons';
import { AppText } from '@/components/ui/AppText';
import { colors, fonts, shadows } from '@/theme';

/** Shown while the device is offline; cached content stays visible below. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [offline, setOffline] = useState(false);

  useEffect(
    () =>
      NetInfo.addEventListener((state) =>
        setOffline(state.isConnected === false || state.isInternetReachable === false)
      ),
    []
  );

  if (!offline) return null;
  return (
    <Animated.View
      entering={reduced ? undefined : FadeInUp.duration(220)}
      exiting={reduced ? undefined : FadeOutUp.duration(180)}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[styles.wrap, { top: insets.top + 4 }]}>
      <View style={styles.pill}>
        <WifiOff size={14} color={colors.spotlight} />
        <AppText style={styles.text}>{t('You are offline. Showing saved content.')}</AppText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 90 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.ink,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    ...shadows.raised,
  },
  text: { color: '#FFF', fontSize: 12, fontFamily: fonts.medium },
});
