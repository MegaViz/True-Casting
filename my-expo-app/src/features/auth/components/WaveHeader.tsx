import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FadeInView } from '@/components/ui';
import { colors, gradients } from '@/theme';

/** Dark Velvet Night auth header with Spotlight ambient ring and wave edge. */
export function WaveHeader({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const waveH = 48;

  return (
    <View>
      <LinearGradient
        colors={gradients.velvetCrimson}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.dark, { paddingTop: Math.max(insets.top, 20) + 26 }]}>
        <View style={styles.ring} pointerEvents="none" />
        <View style={styles.goldGlow} pointerEvents="none" />
        <FadeInView distance={10}>{children}</FadeInView>
      </LinearGradient>
      <Svg width={width} height={waveH} viewBox={`0 0 ${width} ${waveH}`} style={styles.wave}>
        <Path
          d={`M0 0 H${width} V${waveH} C${width * 0.88} ${waveH * 0.3}, ${width * 0.76} ${waveH * 0.02}, ${width * 0.58} ${waveH * 0.02} C${width * 0.36} ${waveH * 0.02}, ${width * 0.18} ${waveH * 0.78}, 0 ${waveH * 0.86} Z`}
          fill={colors.ink}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  dark: {
    backgroundColor: colors.ink,
    paddingHorizontal: 22,
    paddingBottom: 18,
    overflow: 'hidden',
  },
  ring: {
    position: 'absolute',
    right: -48,
    top: -42,
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 24,
    borderColor: 'rgba(215,38,61,0.16)',
  },
  goldGlow: {
    position: 'absolute',
    right: 34,
    top: 24,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(242,169,59,0.08)',
  },
  wave: { marginTop: -1 },
});
