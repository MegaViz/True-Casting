import type { ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChevronLeft } from '@/components/icons';
import { colors, spacing } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { ScalePressable } from '@/components/ui/Motion';

/** Full-height page with safe-area top padding and the app background. */
export function Screen({
  children,
  style,
  dark,
  edgesTop = true,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  dark?: boolean;
  edgesTop?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: edgesTop ? insets.top : 0,
          backgroundColor: dark ? colors.ink : colors.background,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function ScrollBody({
  children,
  contentContainerStyle,
  ...rest
}: ScrollViewProps & { children: ReactNode }) {
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        { paddingHorizontal: spacing.gutter, paddingBottom: 40 },
        contentContainerStyle,
      ]}
      {...rest}>
      {children}
    </ScrollView>
  );
}

export function IconButton({
  onPress,
  children,
  label,
  style,
}: {
  onPress?: () => void;
  children: ReactNode;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <ScalePressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      scaleTo={0.88}
      activeOpacity={0.75}
      style={[styles.iconBtn, style]}>
      {children}
    </ScalePressable>
  );
}

/** Centered title header with optional back button and right action. */
export function Header({
  title,
  back = true,
  onBack,
  right,
}: {
  title?: string;
  back?: boolean;
  onBack?: () => void;
  right?: ReactNode;
}) {
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <View style={styles.header}>
      <View style={styles.side}>
        {back ? (
          <IconButton label="Go back" onPress={onBack ?? goBack} style={styles.backBtn}>
            <ChevronLeft size={21} color={colors.text} strokeWidth={2.1} />
          </IconButton>
        ) : null}
      </View>
      {title ? (
        <AppText variant="h3" style={styles.title} numberOfLines={1}>
          {title}
        </AppText>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <View style={[styles.side, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

/** Bottom area for a primary action, kept comfortably above the home indicator / system nav bar. */
export function Footer({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.footer, style, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
      {children}
    </View>
  );
}

/** Bottom scroll padding needed to clear the floating TabBar and system navigation bar. */
export function useTabBarPadding(extra = 16) {
  const insets = useSafeAreaInsets();
  return Math.max(insets.bottom + 8, 16) + 62 + extra;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 6,
  },
  side: { minWidth: 48, flexShrink: 0, justifyContent: 'center' },
  title: { flex: 1, minWidth: 0, textAlign: 'center', fontSize: 17.5 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  footer: {
    paddingHorizontal: spacing.gutter,
    paddingTop: 12,
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
