import { useEffect, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { colors, durations, easings, springs } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface ScalePressableProps extends Omit<PressableProps, 'style'> {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Target scale when pressed (default 0.975). */
  scaleTo?: number;
  /** Target opacity when pressed (default 0.94). */
  activeOpacity?: number;
}

/**
 * Tactile UI-thread pressable using Reanimated spring physics.
 * Drops into any button, card, chip, or action row without JS-thread lag.
 */
export function ScalePressable({
  children,
  style,
  scaleTo = 0.975,
  activeOpacity = 0.94,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: ScalePressableProps) {
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => {
    if (reduced) {
      return { opacity: pressed.value ? activeOpacity : 1 };
    }
    return {
      transform: [{ scale: 1 - pressed.value * (1 - scaleTo) }],
      opacity: 1 - pressed.value * (1 - activeOpacity),
    };
  });

  const handlePressIn = (e: GestureResponderEvent) => {
    if (!disabled) {
      pressed.value = reduced ? 1 : withSpring(1, springs.press);
    }
    onPressIn?.(e);
  };

  const handlePressOut = (e: GestureResponderEvent) => {
    pressed.value = reduced ? 0 : withSpring(0, springs.press);
    onPressOut?.(e);
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[animatedStyle, style]}>
      {children}
    </AnimatedPressable>
  );
}

/**
 * Exponential ease-out entrance from a subtle vertical offset.
 * Honors Reduce Motion by settling immediately.
 */
export function FadeInView({
  children,
  delay = 0,
  distance = 12,
  duration = durations.slow,
  style,
}: {
  children: ReactNode;
  delay?: number;
  distance?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(delay, withTiming(1, { duration, easing: easings.out }));
  }, [delay, duration, progress, reduced]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * distance }],
  }));

  return <Animated.View style={[animatedStyle, style]}>{children}</Animated.View>;
}

/**
 * Smoothly animated progress track used across onboarding steps, upload tiles, and profile strength.
 */
export function AnimatedProgressBar({
  progress,
  height = 4,
  trackColor = colors.track,
  fillColor = colors.primary,
  style,
}: {
  /** Normalized 0..1 progress. */
  progress: number;
  height?: number;
  trackColor?: string;
  fillColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const reduced = useReducedMotion();
  const widthVal = useSharedValue(clamped);

  useEffect(() => {
    widthVal.value = reduced ? clamped : withSpring(clamped, springs.snappy);
  }, [clamped, reduced, widthVal]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${widthVal.value * 100}%`,
  }));

  return (
    <View
      style={[
        styles.progressTrack,
        { height, borderRadius: height / 2, backgroundColor: trackColor },
        style,
      ]}>
      <Animated.View
        style={[
          styles.progressFill,
          { height, borderRadius: height / 2, backgroundColor: fillColor },
          fillStyle,
        ]}
      />
    </View>
  );
}

/** Ambient breathing indicator dot for live campaigns, unread counts, and online status. */
export function PulseDot({
  color = colors.primary,
  size = 8,
  style,
}: {
  color?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [pulse, reduced]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.9 }],
    opacity: 0.45 * (1 - pulse.value),
  }));

  return (
    <View
      style={[
        { width: size, height: size, alignItems: 'center', justifyContent: 'center' },
        style,
      ]}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
          },
          ringStyle,
        ]}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

/** Smooth 3-dot wave typing indicator for chat. */
export function TypingDots({ color = colors.primary }: { color?: string }) {
  const reduced = useReducedMotion();
  const d1 = useSharedValue(0);
  const d2 = useSharedValue(0);
  const d3 = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    const wave = (delayMs: number) =>
      withDelay(
        delayMs,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 280, easing: Easing.out(Easing.ease) }),
            withTiming(0, { duration: 360, easing: Easing.in(Easing.ease) }),
            withDelay(360, withTiming(0, { duration: 10 }))
          ),
          -1,
          false
        )
      );
    d1.value = wave(0);
    d2.value = wave(140);
    d3.value = wave(280);
  }, [d1, d2, d3, reduced]);

  const s1 = useAnimatedStyle(() => ({
    transform: [{ translateY: -d1.value * 3.5 }],
    opacity: 0.45 + d1.value * 0.55,
  }));
  const s2 = useAnimatedStyle(() => ({
    transform: [{ translateY: -d2.value * 3.5 }],
    opacity: 0.45 + d2.value * 0.55,
  }));
  const s3 = useAnimatedStyle(() => ({
    transform: [{ translateY: -d3.value * 3.5 }],
    opacity: 0.45 + d3.value * 0.55,
  }));

  return (
    <View style={styles.dotsRow}>
      <Animated.View style={[styles.dot, { backgroundColor: color }, s1]} />
      <Animated.View style={[styles.dot, { backgroundColor: color }, s2]} />
      <Animated.View style={[styles.dot, { backgroundColor: color }, s3]} />
    </View>
  );
}

const styles = StyleSheet.create({
  progressTrack: { overflow: 'hidden', alignSelf: 'stretch' },
  progressFill: { alignSelf: 'flex-start' },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 14 },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
});
