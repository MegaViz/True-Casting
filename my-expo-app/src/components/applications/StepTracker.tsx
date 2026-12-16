import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

import type { ApplicationStatus } from '@/api/types';
import { Check } from '@/components/icons';
import { AppText } from '@/components/ui';
import { colors, fonts, springs } from '@/theme';

function TrackerNode({
  index,
  label,
  done,
  isDeclineNode,
}: {
  index: number;
  label: string;
  done: boolean;
  isDeclineNode: boolean;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(done ? 0.8 : 1);

  useEffect(() => {
    if (reduced || !done) {
      scale.value = 1;
      return;
    }
    scale.value = withDelay(index * 70, withSpring(1, springs.snappy));
  }, [done, index, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <View style={styles.node}>
      <Animated.View
        style={[
          styles.dot,
          done && { backgroundColor: isDeclineNode ? colors.ink : colors.primary },
          !done && { backgroundColor: colors.track },
          animStyle,
        ]}>
        {done ? (
          <Check size={12} color="#FFF" strokeWidth={3} />
        ) : (
          <AppText style={{ fontSize: 11, fontFamily: fonts.semibold, color: '#9A938B' }}>
            {index + 1}
          </AppText>
        )}
      </Animated.View>
      <AppText
        style={{
          fontSize: 11.5,
          marginTop: 6,
          fontFamily: done ? fonts.medium : fonts.regular,
          color: done ? colors.text : colors.textMuted,
        }}>
        {label}
      </AppText>
    </View>
  );
}

/** Horizontal 3-step progress (Applied → Shortlisted → Selected / Declined). */
export function StepTracker({ status }: { status: ApplicationStatus }) {
  const { t } = useTranslation();
  const declined = status === 'DECLINED' || status === 'WITHDRAWN';
  const reached = declined ? 2 : status === 'SELECTED' ? 2 : status === 'SHORTLISTED' ? 1 : 0;
  const labels = [
    t('Applied'),
    t('Shortlisted'),
    status === 'WITHDRAWN' ? t('Withdrawn') : declined ? t('Declined') : t('Selected'),
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.lineRow}>
        {[0, 1].map((i) => {
          const on = i < reached;
          const final = declined && i === 1;
          return (
            <View
              key={i}
              style={[
                styles.line,
                { backgroundColor: final ? colors.ink : on ? colors.primary : colors.track },
              ]}
            />
          );
        })}
      </View>
      <View style={styles.nodes}>
        {labels.map((label, i) => (
          <TrackerNode
            key={label}
            index={i}
            label={label}
            done={i <= reached}
            isDeclineNode={declined && i === 2}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 16 },
  lineRow: { position: 'absolute', top: 10, left: '16.6%', right: '16.6%', flexDirection: 'row' },
  line: { flex: 1, height: 2.5, borderRadius: 2 },
  nodes: { flexDirection: 'row' },
  node: { flex: 1, alignItems: 'center' },
  dot: { width: 23, height: 23, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
