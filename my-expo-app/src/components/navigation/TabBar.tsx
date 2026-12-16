import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { LucideIcon } from '@/components/icons';
import { AppText } from '@/components/ui';
import { colors, fonts, springs } from '@/theme';

export interface TabConfig {
  label: string;
  icon: LucideIcon;
  badge?: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PILL_LAYOUT = LinearTransition.springify().damping(22).stiffness(280).mass(0.8);

function TabItem({
  tab,
  focused,
  label,
  onPress,
}: {
  tab: TabConfig;
  focused: boolean;
  label: string;
  onPress: () => void;
}) {
  const Icon = tab.icon;
  const reduced = useReducedMotion();
  const iconScale = useSharedValue(1);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    if (reduced) return;
    if (focused) {
      iconScale.value = withSequence(
        withSpring(1.15, springs.press),
        withSpring(1, springs.snappy)
      );
    } else {
      iconScale.value = withSpring(1, springs.snappy);
    }
  }, [focused, iconScale, reduced]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value * pressScale.value }],
  }));

  return (
    <AnimatedPressable
      layout={reduced ? undefined : PILL_LAYOUT}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={tab.badge ? `${label}, ${tab.badge}` : label}
      onPress={onPress}
      onPressIn={() => {
        if (!reduced) pressScale.value = withSpring(0.92, springs.press);
      }}
      onPressOut={() => {
        if (!reduced) pressScale.value = withSpring(1, springs.press);
      }}
      style={[styles.item, focused && styles.active]}>
      <Animated.View style={iconStyle}>
        <Icon size={20} color={focused ? '#FFF' : colors.textSecondary} strokeWidth={2} />
        {tab.badge ? (
          <View style={styles.badge}>
            <AppText
              maxFontSizeMultiplier={1.15}
              style={{ color: '#FFF', fontSize: 9.5, fontFamily: fonts.bold }}>
              {tab.badge > 9 ? '9+' : tab.badge}
            </AppText>
          </View>
        ) : null}
      </Animated.View>
      {focused ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(160)}
          style={{ flexShrink: 1 }}>
          <AppText
            maxFontSizeMultiplier={1.2}
            style={{ color: '#FFF', fontFamily: fonts.semibold, fontSize: 13 }}
            numberOfLines={1}>
            {label}
          </AppText>
        </Animated.View>
      ) : null}
    </AnimatedPressable>
  );
}

/** Floating pill tab bar: the active tab smoothly morphs into a Premiere Red pill. */
export function TabBar({
  state,
  navigateToTab,
  tabs,
}: BottomTabBarProps & { tabs: Record<string, TabConfig> }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.wrap, { paddingBottom: Math.max(insets.bottom + 8, 16) }]}
      pointerEvents="box-none">
      <View style={styles.bar}>
        {state.routes.map((route, index) => {
          const tab = tabs[route.name];
          if (!tab) return null;
          const focused = state.index === index;
          const label = t(tab.label);
          return (
            <TabItem
              key={route.key}
              tab={tab}
              focused={focused}
              label={label}
              onPress={() => {
                if (!focused) navigateToTab(route.key);
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.98)',
    borderRadius: 30,
    height: 60,
    paddingHorizontal: 6,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 46,
    minWidth: 46,
    paddingHorizontal: 10,
    flexShrink: 1,
    borderRadius: 23,
  },
  active: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.22)',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: colors.primary,
    borderWidth: 1.5,
    borderColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
