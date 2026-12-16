import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card } from '@/components/ui';
import { fonts } from '@/theme';

/** Titled card used by the talent profile sections. */
export function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card style={{ padding: 17, borderRadius: 20 }}>
      <AppText style={styles.cardTitle}>{title}</AppText>
      <View style={{ marginTop: 12 }}>{children}</View>
    </Card>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontFamily: fonts.displaySemi, fontSize: 17, letterSpacing: -0.2 },
});
