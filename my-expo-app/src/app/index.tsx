import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { LogoLockup } from '@/components/brand/Logo';
import { Screen } from '@/components/ui';

/** Splash (Figma frame 0). The root guard moves on as soon as the session is known. */
export default function Splash() {
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, [fade]);

  return (
    <Screen style={styles.center}>
      <Animated.View
        style={{
          opacity: fade,
          transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
        }}>
        <LogoLockup width={176} />
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
