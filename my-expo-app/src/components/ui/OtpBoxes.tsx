import { type ComponentRef, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui';
import { colors, fonts, radius, springs } from '@/theme';

function OtpCell({
  digit,
  active,
  error,
}: {
  digit: string | undefined;
  active: boolean;
  error?: boolean;
}) {
  const reduced = useReducedMotion();
  const digitScale = useSharedValue(digit ? 1 : 0.7);
  const caretOpacity = useSharedValue(1);

  useEffect(() => {
    if (reduced) {
      digitScale.value = 1;
      return;
    }
    digitScale.value = digit ? withSpring(1, springs.snappy) : 0.7;
  }, [digit, digitScale, reduced]);

  useEffect(() => {
    if (reduced || !active) {
      caretOpacity.value = 1;
      return;
    }
    caretOpacity.value = withRepeat(
      withSequence(
        withTiming(0.15, { duration: 480, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 480, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [active, caretOpacity, reduced]);

  const digitStyle = useAnimatedStyle(() => ({
    transform: [{ scale: digitScale.value }],
  }));

  const caretStyle = useAnimatedStyle(() => ({
    opacity: caretOpacity.value,
  }));

  return (
    <View
      style={[
        styles.box,
        Boolean(digit) && styles.boxFilled,
        active && styles.boxActive,
        error && !digit ? { borderColor: colors.primary } : null,
      ]}>
      {digit ? (
        <Animated.View style={digitStyle}>
          <AppText style={styles.digit}>{digit}</AppText>
        </Animated.View>
      ) : active ? (
        <Animated.View style={[styles.caret, caretStyle]} />
      ) : (
        <View style={styles.dot} />
      )}
    </View>
  );
}

/**
 * Six code boxes backed by one hidden input: system number pad, paste and
 * SMS one-time-code autofill (iOS `oneTimeCode`, Android `sms-otp`).
 */
export function OtpBoxes({
  value,
  onChange,
  length = 6,
  error,
  autoFocus = true,
  accessibilityLabel,
}: {
  value: string;
  onChange: (code: string) => void;
  length?: number;
  error?: boolean;
  autoFocus?: boolean;
  accessibilityLabel: string;
}) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const reduced = useReducedMotion();
  const shakeX = useSharedValue(0);

  useEffect(() => {
    if (!error || reduced) return;
    shakeX.value = withSequence(
      withTiming(-7, { duration: 45 }),
      withTiming(7, { duration: 45 }),
      withTiming(-5, { duration: 45 }),
      withTiming(5, { duration: 45 }),
      withTiming(0, { duration: 45 })
    );
  }, [error, reduced, shakeX]);

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  return (
    <Pressable onPress={() => input.current?.focus()} accessible={false}>
      <Animated.View style={[styles.boxes, shakeStyle]}>
        {Array.from({ length }).map((_, i) => (
          <OtpCell key={i} digit={value[i]} active={i === value.length} error={error} />
        ))}
      </Animated.View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus={autoFocus}
        maxLength={length}
        caretHidden
        accessibilityLabel={accessibilityLabel}
        style={styles.hidden}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: 8 },
  box: {
    flex: 1,
    aspectRatio: 0.9,
    maxHeight: 58,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxFilled: {
    borderColor: colors.ink,
    backgroundColor: '#FFF',
  },
  boxActive: {
    borderColor: colors.primary,
    borderWidth: 2,
    backgroundColor: colors.primarySofter,
  },
  digit: { fontSize: 22, fontFamily: fonts.displayBold, color: colors.ink },
  caret: { width: 2, height: 22, borderRadius: 1, backgroundColor: colors.primary },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.borderStrong },
  hidden: { position: 'absolute', opacity: 0, width: '100%', height: '100%', color: 'transparent' },
});
