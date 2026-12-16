import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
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

import { images } from '@/assets';
import { useSession } from '@/auth/session';
import { Wordmark } from '@/components/brand/Logo';
import { AppText, Button, FadeInView, Footer, Screen, ScrollBody } from '@/components/ui';
import { toast } from '@/state/toast';
import { colors, fonts, springs, useScale } from '@/theme';

function CollagePhoto({
  source,
  w,
  h,
  targetRotateDeg,
  delayMs,
  floatDir = 0,
  z,
}: {
  source: ImageSourcePropType;
  w: number;
  h: number;
  targetRotateDeg: number;
  delayMs: number;
  floatDir?: number;
  z: number;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);
  const float = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(delayMs, withSpring(1, springs.gentle));
    if (floatDir !== 0) {
      float.value = withDelay(
        delayMs + 420,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.ease) }),
            withTiming(-1, { duration: 2800, easing: Easing.inOut(Easing.ease) })
          ),
          -1,
          true
        )
      );
    }
  }, [delayMs, float, floatDir, progress, reduced]);

  const animStyle = useAnimatedStyle(() => {
    const rot = targetRotateDeg * progress.value + float.value * floatDir * 1.1;
    const translateY = (1 - progress.value) * 18 + float.value * floatDir * 3;
    const scale = 0.88 + progress.value * 0.12;
    return {
      opacity: progress.value,
      transform: [{ translateY }, { rotate: `${rot}deg` }, { scale }],
    };
  });

  return (
    <Animated.View style={[styles.photo, { width: w, height: h, zIndex: z }, animStyle]}>
      <Image source={source} style={styles.img} resizeMode="cover" />
    </Animated.View>
  );
}

/** Figma frame 1: welcome with choreographed collage entrance. */
export default function Welcome() {
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const s = useScale();
  const compactH = height < 700;
  const side = Math.min(width * (compactH ? 0.23 : 0.27), compactH ? 104 : 128);
  const center = Math.min(width * (compactH ? 0.27 : 0.32), compactH ? 124 : 152);
  const endedMessage = useSession((st) => st.endedMessage);
  const clearEnded = useSession((st) => st.clearEndedMessage);

  useEffect(() => {
    if (endedMessage) {
      toast.info(endedMessage);
      clearEnded();
    }
  }, [clearEnded, endedMessage]);

  return (
    <Screen>
      <ScrollBody
        contentContainerStyle={{
          alignItems: 'center',
          paddingTop: compactH ? 16 : 28,
          paddingBottom: 24,
          flexGrow: 1,
          justifyContent: 'center',
        }}>
        <FadeInView delay={0} distance={8}>
          <Wordmark size={25} />
        </FadeInView>

        <View
          style={[styles.collage, { height: center * 1.36 + 24, marginTop: compactH ? 18 : 26 }]}>
          <View style={styles.glowPrimary} pointerEvents="none" />
          <View style={styles.glowSpotlight} pointerEvents="none" />
          <CollagePhoto
            source={images.welcomeLeft}
            w={side}
            h={side * 1.32}
            targetRotateDeg={-5}
            delayMs={120}
            floatDir={-1}
            z={1}
          />
          <View style={{ marginHorizontal: -side * 0.18, zIndex: 2 }}>
            <CollagePhoto
              source={images.welcomeCenter}
              w={center}
              h={center * 1.3}
              targetRotateDeg={0}
              delayMs={40}
              floatDir={0}
              z={2}
            />
          </View>
          <CollagePhoto
            source={images.welcomeRight}
            w={side}
            h={side * 1.32}
            targetRotateDeg={5}
            delayMs={180}
            floatDir={1}
            z={1}
          />
        </View>

        <FadeInView delay={180} distance={10} style={{ alignItems: 'center' }}>
          <View style={styles.eyebrowPill}>
            <AppText variant="eyebrow" style={{ letterSpacing: 1.4 }}>
              {t('One profile. Two careers.')}
            </AppText>
          </View>
          <AppText align="center" style={[styles.title, { fontSize: s(29), lineHeight: s(35) }]}>
            {t('Find work that fits your talent.')}
          </AppText>
          <AppText align="center" style={styles.sub}>
            {t('Brand collaborations and casting opportunities in one verified network.')}
          </AppText>
        </FadeInView>
      </ScrollBody>
      <Footer style={{ paddingHorizontal: 20 }}>
        <Button label={t('Create a free profile')} onPress={() => router.push('/sign-up')} arrow />
        <Button
          label={t('Add an existing account')}
          variant="outline"
          onPress={() => router.push('/sign-in')}
        />
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  collage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  glowPrimary: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(215,38,61,0.08)',
    transform: [{ translateX: -36 }, { translateY: 12 }],
  },
  glowSpotlight: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(242,169,59,0.1)',
    transform: [{ translateX: 44 }, { translateY: -12 }],
  },
  photo: {
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#FFF',
    backgroundColor: colors.beige,
    overflow: 'hidden',
  },
  img: { width: '100%', height: '100%' },
  eyebrowPill: {
    marginTop: 10,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  title: {
    fontFamily: fonts.displayBold,
    color: colors.ink,
    letterSpacing: -0.5,
    marginTop: 14,
    paddingHorizontal: 10,
  },
  sub: {
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
    paddingHorizontal: 18,
  },
});
