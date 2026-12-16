import { Image, View } from 'react-native';

import { images } from '@/assets';
import { AppText } from '@/components/ui/AppText';
import { colors, fonts } from '@/theme';

/** "True Casting" wordmark in Bricolage Grotesque: red True, ink Casting. */
export function Wordmark({ size = 20, onDark }: { size?: number; onDark?: boolean }) {
  return (
    <AppText
      style={{
        fontFamily: fonts.displayBold,
        fontSize: size,
        lineHeight: Math.round(size * 1.25),
        letterSpacing: -size * 0.025,
      }}>
      <AppText style={{ fontFamily: fonts.displayBold, fontSize: size, color: colors.primary }}>
        True{' '}
      </AppText>
      <AppText
        style={{
          fontFamily: fonts.displayBold,
          fontSize: size,
          color: onDark ? '#F7F3EF' : colors.ink,
        }}>
        Casting
      </AppText>
    </AppText>
  );
}

/** TC★ mark extracted from the design reference, plus wordmark. */
export function LogoLockup({ width = 140 }: { width?: number }) {
  return (
    <View style={{ alignItems: 'center', gap: 16 }}>
      <Image
        source={images.logoMark}
        style={{ width, height: width / 1.76 }}
        resizeMode="contain"
      />
      <Wordmark size={Math.round(width * 0.18)} />
    </View>
  );
}
