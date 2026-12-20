import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleAlert, CircleCheck, Info } from '@/components/icons';
import { AppText } from '@/components/ui/AppText';
import { colors, durations, fonts, shadows, springs } from '@/theme';
import { useToastStore } from '@/store/toast';

const ICONS = { success: CircleCheck, error: CircleAlert, info: Info } as const;

/** Toast host shown at the top of the screen with Reanimated spring slide-down. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const current = useToastStore((s) => s.current);
  const hide = useToastStore((s) => s.hide);
  const reduced = useReducedMotion();
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(-24);
  const scale = useSharedValue(0.94);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!current) return;
    if (timer.current) clearTimeout(timer.current);
    if (reduced) {
      opacity.value = 1;
      translateY.value = 0;
      scale.value = 1;
    } else {
      opacity.value = withTiming(1, { duration: durations.fast });
      translateY.value = withSpring(0, springs.snappy);
      scale.value = withSpring(1, springs.snappy);
    }
    timer.current = setTimeout(
      () => {
        if (reduced) {
          hide();
          return;
        }
        opacity.value = withTiming(0, { duration: durations.normal });
        translateY.value = withTiming(-18, { duration: durations.normal }, (done) => {
          if (done) runOnJS(hide)();
        });
      },
      current.tone === 'error' ? 3600 : 2200
    );
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [current, hide, opacity, reduced, scale, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  const Icon = current ? ICONS[current.tone] : CircleCheck;
  const iconBg =
    current?.tone === 'error'
      ? 'rgba(215,38,61,0.22)'
      : current?.tone === 'info'
        ? 'rgba(242,169,59,0.2)'
        : 'rgba(46,138,94,0.25)';
  const iconColor =
    current?.tone === 'error' ? '#FF8FA6' : current?.tone === 'info' ? colors.spotlight : '#6EE7B7';

  return (
    <View style={{ flex: 1 }}>
      {children}
      {current ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[styles.wrap, { top: insets.top + 10 }, animStyle]}>
          <View style={styles.toast}>
            <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
              <Icon size={17} color={iconColor} />
            </View>
            <AppText style={styles.text}>{current.message}</AppText>
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 20, right: 20, alignItems: 'center', zIndex: 100 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.ink,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    maxWidth: '100%',
    ...shadows.raised,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { color: '#FFF', fontFamily: fonts.medium, fontSize: 13.5, flexShrink: 1 },
});
