import { StyleSheet, View } from 'react-native';

import { Check } from '@/components/icons';
import { AppText, FadeInView } from '@/components/ui';
import { colors, fonts } from '@/theme';

export interface TimelineEntry {
  label: string;
  meta: string;
  done: boolean;
  /** Final node drawn dark (declined / withdrawn). */
  negative?: boolean;
}

/** Vertical status timeline with staggered entrance. */
export function Timeline({ entries }: { entries: TimelineEntry[] }) {
  return (
    <View style={{ marginTop: 16 }}>
      {entries.map((entry, i) => {
        const last = i === entries.length - 1;
        return (
          <FadeInView key={entry.label} delay={i * 75} distance={8} style={styles.row}>
            <View style={{ alignItems: 'center' }}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: entry.done
                      ? entry.negative
                        ? colors.ink
                        : colors.primary
                      : colors.beige,
                  },
                ]}>
                {entry.done ? (
                  <Check size={20} color="#FFF" strokeWidth={2.4} />
                ) : (
                  <AppText style={{ fontFamily: fonts.bold, color: colors.textSecondary }}>
                    {i + 1}
                  </AppText>
                )}
              </View>
              {!last ? (
                <View
                  style={[
                    styles.line,
                    { backgroundColor: entry.done ? colors.primary : colors.track },
                  ]}
                />
              ) : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : 22, paddingTop: 2 }}>
              <AppText style={{ fontSize: 17, fontFamily: fonts.displaySemi }}>
                {entry.label}
              </AppText>
              <AppText style={{ color: colors.textSecondary, fontSize: 13.5, marginTop: 5 }}>
                {entry.meta}
              </AppText>
            </View>
          </FadeInView>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 16 },
  dot: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  line: { width: 3, flex: 1, minHeight: 22, borderRadius: 2, marginVertical: 2 },
});
