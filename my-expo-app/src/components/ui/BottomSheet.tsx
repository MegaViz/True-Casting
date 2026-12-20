import { useEffect, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, durations, easings, shadows, springs } from '@/theme';
import { AppText } from '@/components/ui/AppText';

interface Props {
  visible: boolean;
  onClose: () => void;
  eyebrow?: string;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Tactile bottom sheet with Reanimated backdrop fade, spring entrance,
 * and interactive pan-down-to-dismiss handle.
 */
export function BottomSheet({ visible, onClose, eyebrow, title, children, footer }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const backdrop = useSharedValue(0);
  const translateY = useSharedValue(240);

  useEffect(() => {
    if (visible) {
      if (reduced) {
        backdrop.set(1);
        translateY.set(0);
      } else {
        backdrop.set(withTiming(1, { duration: durations.normal, easing: easings.out }));
        translateY.set(180);
        translateY.set(withSpring(0, springs.sheet));
      }
    } else {
      backdrop.set(0);
      translateY.set(240);
    }
  }, [backdrop, reduced, translateY, visible]);

  const dismiss = () => {
    if (reduced) {
      onClose();
      return;
    }
    backdrop.set(withTiming(0, { duration: durations.fast }));
    translateY.set(
      withTiming(height * 0.45, { duration: durations.fast }, (finished) => {
        if (finished) runOnJS(onClose)();
      })
    );
  };

  const pan = Gesture.Pan()
    .activeOffsetY(6)
    .onUpdate((e) => {
      translateY.set(e.translationY < 0 ? e.translationY * 0.14 : e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > 90 || e.velocityY > 650) {
        backdrop.set(withTiming(0, { duration: durations.fast }));
        translateY.set(
          withTiming(height * 0.45, { duration: durations.fast }, (finished) => {
            if (finished) runOnJS(onClose)();
          })
        );
      } else {
        translateY.set(withSpring(0, springs.sheet));
      }
    });

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdrop.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={dismiss}
      statusBarTranslucent>
      <GestureHandlerRootView style={styles.flex}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}>
          <Animated.View style={[styles.backdropWrap, backdropStyle]}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={dismiss}
              accessibilityLabel="Close sheet"
            />
          </Animated.View>
          <Animated.View
            style={[
              styles.sheet,
              { maxHeight: height * 0.9, paddingBottom: Math.max(insets.bottom, 16) + 8 },
              sheetStyle,
            ]}>
            <GestureDetector gesture={pan}>
              <View style={styles.handleZone}>
                <View style={styles.handle} />
              </View>
            </GestureDetector>
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
              showsVerticalScrollIndicator={false}>
              {eyebrow ? <AppText variant="eyebrow">{eyebrow}</AppText> : null}
              {title ? (
                <AppText variant="h1" style={{ marginTop: 10, marginBottom: 16 }}>
                  {title}
                </AppText>
              ) : null}
              {children}
            </ScrollView>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'flex-end' },
  backdropWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.overlay,
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.65)',
    ...shadows.raised,
  },
  handleZone: { paddingTop: 10, paddingBottom: 10, alignItems: 'center' },
  handle: {
    width: 40,
    height: 4.5,
    borderRadius: 2.5,
    backgroundColor: colors.borderStrong,
  },
  body: { paddingHorizontal: 20, paddingTop: 4 },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
