import { StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components/ui';
import { colors } from '@/theme';

export interface DetailField {
  label: string;
  value: string;
}

/** Two-column label/value grid (Figma listing detail and application detail). */
export function DetailFields({ fields }: { fields: DetailField[] }) {
  const shown = fields.filter((f) => f.value);
  const pairs: DetailField[][] = [];
  for (let i = 0; i < shown.length; i += 2) pairs.push(shown.slice(i, i + 2));
  return (
    <Card style={{ paddingVertical: 4 }}>
      {pairs.map((pair, i) => (
        <View key={i} style={[styles.row, i < pairs.length - 1 && styles.border]}>
          {pair.map((f) => (
            <View key={f.label} style={{ flex: 1 }}>
              <AppText style={styles.label}>{f.label}</AppText>
              <AppText style={styles.value}>{f.value}</AppText>
            </View>
          ))}
          {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  border: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  label: { color: colors.textSecondary, fontSize: 12.5 },
  value: { fontSize: 14.5, marginTop: 4 },
});
