import { Search } from '@/components/icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { colors, fonts, radius } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Checkbox, Radio } from '@/components/ui/Controls';

export interface PickerOption<T extends string | number> {
  value: T;
  label: string;
}

/** Single or multi choice list in a bottom sheet, with search for long lists. */
export function PickerSheet<T extends string | number>({
  visible,
  title,
  eyebrow,
  options,
  value,
  multiple,
  max,
  onChange,
  onClose,
}: {
  visible: boolean;
  title: string;
  eyebrow?: string;
  options: PickerOption<T>[];
  value: T[];
  multiple?: boolean;
  max?: number;
  onChange: (value: T[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<T[] | null>(null);
  const selected = draft ?? value;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const close = () => {
    setDraft(null);
    setQuery('');
    onClose();
  };

  const toggle = (v: T) => {
    if (!multiple) {
      onChange([v]);
      close();
      return;
    }
    const next = selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v];
    if (max && next.length > max) return;
    setDraft(next);
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      eyebrow={eyebrow ?? (multiple ? t('Select all that apply') : t('Select'))}
      title={title}
      footer={
        multiple ? (
          <Button
            label={t('Done')}
            onPress={() => {
              onChange(selected);
              close();
            }}
          />
        ) : undefined
      }>
      {options.length > 8 ? (
        <View style={styles.search}>
          <Search size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('Search')}
            placeholderTextColor={colors.textPlaceholder}
            style={styles.searchInput}
            accessibilityLabel={t('Search')}
          />
        </View>
      ) : null}
      <View style={styles.list}>
        {filtered.map((o, i) => {
          const on = selected.includes(o.value);
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityState={multiple ? { checked: on } : { selected: on }}
              onPress={() => toggle(o.value)}
              style={({ pressed }) => [
                styles.row,
                i > 0 && styles.rowBorder,
                on && { backgroundColor: colors.primarySofter },
                pressed && { backgroundColor: colors.beigeSoft },
              ]}>
              {multiple ? (
                <Checkbox checked={on} onChange={() => toggle(o.value)} />
              ) : (
                <Radio selected={on} />
              )}
              <AppText style={{ fontSize: 15, flex: 1 }}>{o.label}</AppText>
            </Pressable>
          );
        })}
        {filtered.length === 0 ? (
          <AppText variant="small" style={{ padding: 16 }}>
            {t('No matches')}
          </AppText>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.text,
    padding: 0,
  },
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    overflow: 'hidden',
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    minHeight: 48,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
});
