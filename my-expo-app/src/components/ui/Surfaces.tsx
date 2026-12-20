import { useEffect, type ReactNode } from 'react';
import {
  Image,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { Check, Plus } from '@/components/icons';
import { colors, fonts, radius, springs } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AnimatedProgressBar, ScalePressable } from '@/components/ui/Motion';

export function Card({
  children,
  style,
  onPress,
  padded = true,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
}) {
  const content = [styles.card, padded && styles.padded, style];
  if (onPress) {
    return (
      <ScalePressable onPress={onPress} scaleTo={0.985} activeOpacity={0.95} style={content}>
        {children}
      </ScalePressable>
    );
  }
  return <View style={content}>{children}</View>;
}

/** Rounded square with an initial — used for brand / producer marks. */
export function InitialAvatar({
  initial,
  size = 52,
  tone = 'dark',
}: {
  initial: string;
  size?: number;
  tone?: 'dark' | 'primary' | 'onDark';
}) {
  const bg = tone === 'primary' ? colors.primary : colors.ink;
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size * 0.28, backgroundColor: bg },
      ]}>
      <AppText style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: size * 0.38 }}>
        {initial}
      </AppText>
    </View>
  );
}

export function PhotoAvatar({
  source,
  size = 56,
  rounded = 14,
  style,
}: {
  source: ImageSourcePropType;
  size?: number;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ width: size, height: size, borderRadius: rounded, overflow: 'hidden' }, style]}>
      <Image source={source} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
    </View>
  );
}

/** Dashed upload tile with an animated progress bar and celebratory check spring. */
export function UploadTile({
  title,
  subtitle,
  onPress,
  done,
  compact,
  style,
  progress,
  error,
  doneLabel,
}: {
  title: string;
  subtitle?: string;
  onPress: () => void;
  done?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  /** 0–100 while uploading. */
  progress?: number | null;
  error?: string | null;
  doneLabel?: string;
}) {
  const uploading = progress !== null && progress !== undefined;
  const reduced = useReducedMotion();
  const badgeScale = useSharedValue(done ? 1 : 0.92);

  useEffect(() => {
    if (reduced) {
      badgeScale.value = 1;
      return;
    }
    badgeScale.value = done ? withSpring(1.06, springs.snappy) : withSpring(1, springs.press);
  }, [badgeScale, done, reduced]);

  const badgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.value }],
  }));

  const note = uploading
    ? `${progress}%`
    : error
      ? error
      : done
        ? (doneLabel ?? 'Uploaded · tap to replace')
        : subtitle;

  return (
    <ScalePressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={note}
      disabled={uploading}
      onPress={onPress}
      scaleTo={0.975}
      style={[
        styles.upload,
        compact && { paddingVertical: 16, paddingHorizontal: 8 },
        (done || uploading) && {
          borderColor: colors.primary,
          borderStyle: 'solid',
          backgroundColor: colors.primarySofter,
        },
        error ? { borderColor: colors.primary } : null,
        style,
      ]}>
      <Animated.View
        style={[styles.uploadPlus, done && { backgroundColor: colors.primary }, badgeStyle]}>
        {done ? (
          <Check size={19} color="#FFF" strokeWidth={2.6} />
        ) : (
          <Plus size={19} color={colors.primary} strokeWidth={1.9} />
        )}
      </Animated.View>
      <AppText
        align="center"
        style={{
          fontSize: compact ? 13.5 : 15,
          color: colors.text,
          fontFamily: fonts.semibold,
          marginTop: compact ? 10 : 12,
        }}>
        {title}
      </AppText>
      {note ? (
        <AppText
          align="center"
          style={{
            fontSize: compact ? 11.5 : 13,
            color: error ? colors.primary : colors.textMuted,
            marginTop: 4,
          }}>
          {note}
        </AppText>
      ) : null}
      {uploading ? (
        <AnimatedProgressBar
          progress={(progress ?? 0) / 100}
          height={4}
          style={{ marginTop: 10 }}
        />
      ) : null}
    </ScalePressable>
  );
}

/** Editorial note box with crisp hairline border (pink, beige, or spotlight). */
export function NoteBox({
  children,
  tone = 'pink',
  style,
}: {
  children: ReactNode;
  tone?: 'pink' | 'beige' | 'spotlight';
  style?: StyleProp<ViewStyle>;
}) {
  const palette =
    tone === 'pink'
      ? { bg: colors.primarySoft, border: '#F5CBD4' }
      : tone === 'spotlight'
        ? { bg: colors.spotlightSoft, border: colors.spotlightBorder }
        : { bg: colors.beigeSoft, border: colors.border };

  return (
    <View
      style={[styles.note, { backgroundColor: palette.bg, borderColor: palette.border }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  padded: { padding: 16 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  upload: {
    minWidth: 0,
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderDashed,
    backgroundColor: colors.surface,
  },
  uploadPlus: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    borderRadius: radius.md + 2,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
