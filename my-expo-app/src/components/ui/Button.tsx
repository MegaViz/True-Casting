import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { ArrowRight } from '@/components/icons';
import { colors, fonts, gradients, radius, springs } from '@/theme';
import { AppText } from '@/components/ui/AppText';

type Variant = 'primary' | 'outline' | 'dark' | 'ghost';
type Size = 'lg' | 'md' | 'sm';

interface Props {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  arrow?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}

const HEIGHT: Record<Size, number> = { lg: 50, md: 44, sm: 36 };
const FONT: Record<Size, number> = { lg: 15.5, md: 14, sm: 13 };
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  disabled,
  loading,
  arrow,
  icon,
  style,
  fullWidth = true,
}: Props) {
  const isPrimary = variant === 'primary';
  const isDark = variant === 'dark';
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);

  const textColor =
    variant === 'outline' || variant === 'ghost'
      ? colors.text
      : isDark
        ? colors.textOnDark
        : '#FFFFFF';

  const wrapStyle = useAnimatedStyle(() => {
    if (reduced) return { opacity: pressed.value ? 0.9 : 1 };
    return {
      transform: [{ scale: 1 - pressed.value * 0.025 }],
      opacity: 1 - pressed.value * 0.06,
    };
  });

  const arrowStyle = useAnimatedStyle(() => {
    if (reduced || !arrow) return {};
    return {
      transform: [{ translateX: pressed.value * 3 }],
    };
  });

  const borderRadius = size === 'lg' ? radius.md + 2 : radius.sm + 2;
  const inactive = Boolean(disabled || loading);

  const inner = loading ? (
    <ActivityIndicator color={isPrimary || isDark ? '#FFF' : colors.text} />
  ) : (
    <View style={styles.row}>
      {icon}
      <AppText
        align="center"
        style={{
          fontFamily: isPrimary || isDark ? fonts.bold : fonts.semibold,
          fontSize: FONT[size],
          color: textColor,
          flexShrink: 1,
        }}>
        {label}
      </AppText>
      {arrow ? (
        <Animated.View style={arrowStyle}>
          <ArrowRight size={FONT[size] + 2} color={textColor} strokeWidth={2.2} />
        </Animated.View>
      ) : null}
    </View>
  );

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={inactive}
      hitSlop={size === 'sm' ? 4 : undefined}
      onPress={inactive ? undefined : onPress}
      onPressIn={() => {
        if (!inactive) pressed.value = reduced ? 1 : withSpring(1, springs.press);
      }}
      onPressOut={() => {
        pressed.value = reduced ? 0 : withSpring(0, springs.press);
      }}
      style={[
        styles.base,
        { minHeight: HEIGHT[size], borderRadius },
        fullWidth && { alignSelf: 'stretch' },
        variant === 'outline' && styles.outline,
        variant === 'ghost' && styles.ghost,
        disabled && !isPrimary && { opacity: 0.5 },
        wrapStyle,
        style,
      ]}>
      {isPrimary || isDark ? (
        <LinearGradient
          colors={
            isPrimary
              ? disabled
                ? gradients.primaryDisabled
                : gradients.primary
              : gradients.velvet
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius }, !disabled && styles.gradientHighlight]}
        />
      ) : null}
      {inner}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 8,
    overflow: 'hidden',
  },
  gradientHighlight: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.24)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    flexShrink: 1,
  },
  outline: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
});
