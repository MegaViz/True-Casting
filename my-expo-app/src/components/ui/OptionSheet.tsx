import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Radio } from '@/components/ui/Controls';

interface Props {
  visible: boolean;
  title: string;
  eyebrow?: string;
  options: string[];
  value?: string;
  onSelect: (v: string) => void;
  onClose: () => void;
}

/** Single-choice picker presented as a bottom sheet. */
export function OptionSheet({
  visible,
  title,
  eyebrow = 'Select',
  options,
  value,
  onSelect,
  onClose,
}: Props) {
  return (
    <BottomSheet visible={visible} onClose={onClose} eyebrow={eyebrow} title={title}>
      <View style={styles.list}>
        {options.map((o, i) => (
          <Pressable
            key={o}
            accessibilityRole="radio"
            accessibilityState={{ selected: value === o }}
            onPress={() => {
              onSelect(o);
              onClose();
            }}
            style={({ pressed }) => [
              styles.row,
              i > 0 && styles.rowBorder,
              value === o && { backgroundColor: colors.primarySofter },
              pressed && { backgroundColor: colors.beigeSoft },
            ]}>
            <Radio selected={value === o} />
            <AppText style={{ fontSize: 15 }}>{o}</AppText>
          </Pressable>
        ))}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    overflow: 'hidden',
    marginBottom: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, height: 50 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
});
