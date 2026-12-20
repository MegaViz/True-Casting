import { useEffect, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { Check } from '@/components/icons';
import { colors, fonts, radius, springs, type StatusTone } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { ScalePressable } from '@/components/ui/Motion';

/** Selectable chip with an animated filled check when active. */
export function SelectChip({
  label,
  selected,
  onPress,
  size = 'md',
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  size?: 'md' | 'sm';
}) {
  const sm = size === 'sm';
  const reduced = useReducedMotion();
  const checkScale = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    checkScale.value = reduced ? (selected ? 1 : 0) : withSpring(selected ? 1 : 0, springs.snappy);
  }, [checkScale, reduced, selected]);

  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
    opacity: checkScale.value,
  }));

  return (
    <ScalePressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      hitSlop={4}
      onPress={onPress}
      scaleTo={0.955}
      style={[styles.chip, sm && styles.chipSm, selected ? styles.chipOn : styles.chipOff]}>
      {selected ? (
        <Animated.View
          style={[styles.chipCheck, sm && { width: 15, height: 15, borderRadius: 8 }, checkStyle]}>
          <Check size={sm ? 10 : 11} color="#FFF" strokeWidth={3.5} />
        </Animated.View>
      ) : null}
      <AppText
        style={{
          fontSize: sm ? 12.5 : 13.5,
          fontFamily: selected ? fonts.semibold : fonts.medium,
          color: selected ? colors.primary : colors.text,
          flexShrink: 1,
        }}>
        {label}
      </AppText>
    </ScalePressable>
  );
}

/** Small rounded tag. Tone picks the palette; "brand" is the pink pill used for badges. */
export function Tag({
  label,
  tone = 'brand',
  style,
  size = 'sm',
  bordered,
}: {
  label: string;
  tone?: StatusTone | 'brand' | 'spotlight' | 'outline' | 'darkOutline' | 'glass';
  style?: StyleProp<ViewStyle>;
  size?: 'xs' | 'sm' | 'md';
  bordered?: boolean;
}) {
  let bg: string = colors.primarySoft;
  let fg: string = colors.primary;
  let border: string = 'transparent';
  if (tone === 'spotlight') {
    bg = colors.spotlightSoft;
    fg = colors.spotlightInk;
    border = bordered ? colors.spotlightBorder : 'transparent';
  } else if (tone === 'outline') {
    bg = colors.surface;
    fg = colors.textSecondary;
    border = colors.border;
  } else if (tone === 'darkOutline') {
    bg = 'rgba(255,255,255,0.04)';
    fg = '#E1DCE8';
    border = '#3A3444';
  } else if (tone === 'glass') {
    bg = 'rgba(255,255,255,0.16)';
    fg = '#FFFFFF';
    border = 'rgba(255,255,255,0.42)';
  } else if (tone !== 'brand') {
    bg = colors.status[tone].bg;
    fg = colors.status[tone].text;
    border = bordered ? colors.status[tone].border : 'transparent';
  }
  const pad =
    size === 'xs'
      ? { paddingHorizontal: 8, paddingVertical: 3 }
      : size === 'md'
        ? { paddingHorizontal: 11, paddingVertical: 5 }
        : { paddingHorizontal: 10, paddingVertical: 4 };
  return (
    <View style={[styles.tag, pad, { backgroundColor: bg, borderColor: border }, style]}>
      <AppText
        style={{
          color: fg,
          fontFamily: tone === 'outline' || tone === 'darkOutline' ? fonts.medium : fonts.semibold,
          fontSize: size === 'md' ? 12.5 : size === 'xs' ? 11 : 11.5,
        }}>
        {label}
      </AppText>
    </View>
  );
}

/** UI-thread Reanimated spring toggle switch. */
export function Toggle({
  value,
  onChange,
  disabled,
  label,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.value = reduced ? (value ? 1 : 0) : withSpring(value ? 1 : 0, springs.snappy);
  }, [progress, reduced, value]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.track, colors.primary]),
  }));

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: 3 + progress.value * 20 }],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      hitSlop={8}
      style={disabled ? { opacity: 0.55 } : undefined}>
      <Animated.View style={[styles.toggle, trackStyle]}>
        <Animated.View style={[styles.knob, knobStyle]} />
      </Animated.View>
    </Pressable>
  );
}

export function Checkbox({
  checked,
  onChange,
  testID,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(checked ? 1 : 0);

  useEffect(() => {
    scale.value = reduced ? (checked ? 1 : 0) : withSpring(checked ? 1 : 0, springs.snappy);
  }, [checked, reduced, scale]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: scale.value,
  }));

  return (
    <ScalePressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      hitSlop={10}
      scaleTo={0.9}
      onPress={() => onChange(!checked)}
      style={[
        styles.checkbox,
        checked && { backgroundColor: colors.primary, borderColor: colors.primary },
      ]}>
      {checked ? (
        <Animated.View style={iconStyle}>
          <Check size={14} color="#FFF" strokeWidth={3} />
        </Animated.View>
      ) : null}
    </ScalePressable>
  );
}

export function Radio({ selected }: { selected: boolean }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    scale.value = reduced ? (selected ? 1 : 0) : withSpring(selected ? 1 : 0, springs.snappy);
  }, [reduced, scale, selected]);

  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: scale.value,
  }));

  return (
    <View style={[styles.radio, selected && { borderColor: colors.primary }]}>
      {selected ? <Animated.View style={[styles.radioDot, dotStyle]} /> : null}
    </View>
  );
}

/** Two-option segmented control with a smooth Reanimated sliding pill indicator. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  height = 46,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  height?: number;
}) {
  const [width, setWidth] = useState(0);
  const reduced = useReducedMotion();
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const pillWidth = width > 0 && options.length > 0 ? (width - 6) / options.length : 0;
  const offset = useSharedValue(activeIndex * pillWidth);

  useEffect(() => {
    if (pillWidth <= 0) return;
    const target = activeIndex * pillWidth;
    offset.value = reduced ? target : withSpring(target, springs.snappy);
  }, [activeIndex, offset, pillWidth, reduced]);

  const pillStyle = useAnimatedStyle(() => ({
    width: pillWidth,
    transform: [{ translateX: offset.value }],
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
  };

  return (
    <View onLayout={onLayout} style={[styles.segment, { height }]} accessibilityRole="tablist">
      {pillWidth > 0 ? <Animated.View style={[styles.segmentPill, pillStyle]} /> : null}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={[styles.segmentItem, active && pillWidth === 0 && styles.segmentActiveFallback]}>
            <AppText
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={{
                fontFamily: active ? fonts.bold : fonts.semibold,
                fontSize: 13.5,
                color: active ? '#FFF' : colors.textSecondary,
              }}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: colors.divider }, style]} />;
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    minHeight: 40,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  chipSm: { minHeight: 34, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10 },
  chipOff: { backgroundColor: colors.surface, borderColor: colors.border },
  chipOn: { backgroundColor: colors.primarySoft, borderColor: '#F3BCC7' },
  chipCheck: {
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: { borderRadius: radius.pill, borderWidth: 1, alignSelf: 'flex-start' },
  toggle: { width: 48, height: 28, borderRadius: 14, justifyContent: 'center' },
  knob: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFF',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#6B6B72',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.beige,
    borderRadius: 14,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentPill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: 11,
    backgroundColor: colors.primary,
  },
  segmentItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: 11,
    zIndex: 1,
  },
  segmentActiveFallback: { backgroundColor: colors.primary },
});
