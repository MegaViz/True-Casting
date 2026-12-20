import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { errorMessage } from '@/api/errors';
import { CloudOff, Inbox, RotateCcw, type LucideIcon } from '@/components/icons';
import { colors, fonts, radius } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FadeInView } from '@/components/ui/Motion';

export function LoadingState({ label, style }: { label?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.center, style]} accessibilityRole="progressbar">
      <View style={styles.spinnerRing}>
        <ActivityIndicator color={colors.primary} />
      </View>
      {label ? (
        <AppText variant="small" style={{ marginTop: 12 }}>
          {label}
        </AppText>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  body,
  action,
  style,
}: {
  icon?: LucideIcon;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <FadeInView style={[styles.center, styles.pad, style]} distance={10}>
      <View style={styles.iconHalo}>
        <View style={styles.iconWrap}>
          <Icon size={22} color={colors.primary} strokeWidth={1.85} />
        </View>
      </View>
      <AppText variant="h3" align="center" style={{ marginTop: 14 }}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="small" align="center" style={{ marginTop: 6, maxWidth: 280 }}>
          {body}
        </AppText>
      ) : null}
      {action ? (
        <Button
          label={action.label}
          size="md"
          variant="outline"
          fullWidth={false}
          onPress={action.onPress}
          style={{ marginTop: 18 }}
        />
      ) : null}
    </FadeInView>
  );
}

export function ErrorState({
  error,
  onRetry,
  style,
}: {
  error: unknown;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation();
  return (
    <FadeInView style={[styles.center, styles.pad, style]} distance={10}>
      <View style={styles.iconHalo}>
        <View style={styles.iconWrap}>
          <CloudOff size={22} color={colors.primary} strokeWidth={1.85} />
        </View>
      </View>
      <AppText variant="h3" align="center" style={{ marginTop: 14 }}>
        {t('Could not load this')}
      </AppText>
      <AppText variant="small" align="center" style={{ marginTop: 6, maxWidth: 280 }}>
        {errorMessage(error)}
      </AppText>
      {onRetry ? (
        <Button
          label={t('Try again')}
          size="md"
          variant="outline"
          fullWidth={false}
          onPress={onRetry}
          icon={<RotateCcw size={15} color={colors.text} />}
          style={{ marginTop: 18 }}
        />
      ) : null}
    </FadeInView>
  );
}

/**
 * Loading / error / content switch for a query. Cached data is shown even if
 * a refetch fails (offline), so screens open with content.
 */
export function QueryView<T>({
  query,
  children,
  loading,
}: {
  query: { data: T | undefined; error: unknown; isPending: boolean; refetch: () => unknown };
  children: (data: T) => ReactNode;
  loading?: ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isPending && !query.error)
    return <>{loading ?? <LoadingState style={{ flex: 1 }} />}</>;
  return (
    <ErrorState error={query.error} onRetry={() => void query.refetch()} style={{ flex: 1 }} />
  );
}

/** Shimmering placeholder block driven on the Reanimated UI thread. */
export function Skeleton({
  width = '100%',
  height = 16,
  radius: r = 8,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const shimmer = useSharedValue(-1);

  useEffect(() => {
    if (reduced) return;
    shimmer.value = withRepeat(
      withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.ease) }),
      -1,
      false
    );
  }, [reduced, shimmer]);

  const sweepStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shimmer.value * 260 }],
  }));

  return (
    <View
      style={[
        { width, height, borderRadius: r, backgroundColor: colors.beige, overflow: 'hidden' },
        style,
      ]}>
      {!reduced ? (
        <Animated.View style={[StyleSheet.absoluteFill, sweepStyle]}>
          <LinearGradient
            colors={['transparent', 'rgba(255,255,255,0.55)', 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Card-shaped skeletons for feeds and lists. */
export function ListSkeleton({ count = 3, height = 180 }: { count?: number; height?: number }) {
  return (
    <View style={{ gap: 16 }}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} height={height} radius={radius.xxl} />
      ))}
    </View>
  );
}

export function InlineError({ message }: { message: string | null | undefined }) {
  const reduced = useReducedMotion();
  if (!message) return null;
  return (
    <Animated.View entering={reduced ? undefined : FadeInDown.duration(160)}>
      <AppText accessibilityLiveRegion="polite" style={styles.inlineError}>
        {message}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 20 },
  pad: { paddingHorizontal: 24, paddingVertical: 28 },
  spinnerRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primarySofter,
    borderWidth: 1,
    borderColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconHalo: {
    width: 66,
    height: 66,
    borderRadius: 22,
    backgroundColor: colors.primarySofter,
    borderWidth: 1,
    borderColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineError: { color: colors.primary, fontSize: 12.5, marginTop: 5, fontFamily: fonts.medium },
});
