import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { CircleCheck } from '@/components/icons';
import { AppText, Button, FadeInView, Footer, Screen } from '@/components/ui';
import { colors, fonts, springs } from '@/theme';

/** Figma "Submitted for review". */
export default function ListingSubmitted() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : 0.72);

  useEffect(() => {
    if (!reduced) scale.value = withSpring(1, springs.gentle);
  }, [reduced, scale]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Screen>
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
        <Animated.View style={[styles.halo, iconStyle]}>
          <View style={styles.inner}>
            <CircleCheck size={42} color={colors.primary} strokeWidth={1.8} />
          </View>
        </Animated.View>
        <FadeInView delay={90} distance={10} style={{ alignItems: 'center', gap: 10 }}>
          <AppText
            align="center"
            accessibilityRole="header"
            style={{ fontFamily: fonts.displayBold, fontSize: 26, color: colors.ink }}>
            {t('Your post is on its way.')}
          </AppText>
          <AppText align="center" style={{ color: colors.textSecondary, lineHeight: 22 }}>
            {t("It goes live once approved. We'll notify you when the review is complete.")}
          </AppText>
        </FadeInView>
      </View>
      <Footer>
        <Button
          label={t('View My Posts')}
          arrow
          onPress={() => router.replace('/company/listings')}
        />
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  halo: {
    width: 92,
    height: 92,
    borderRadius: 30,
    backgroundColor: colors.primarySofter,
    borderWidth: 1,
    borderColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
