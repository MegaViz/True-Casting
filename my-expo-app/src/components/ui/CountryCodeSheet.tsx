import type { CountryCode } from 'libphonenumber-js';
import { Check, Search } from '@/components/icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { getCountryOptions } from '@/lib/phone';
import { colors, fonts, radius } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';

/** Searchable country-code selector modal styled with the app theme. */
export function CountryCodeSheet({
  visible,
  country,
  onSelect,
  onClose,
}: {
  visible: boolean;
  country: CountryCode;
  onSelect: (code: CountryCode) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const countries = useMemo(() => getCountryOptions(), []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        c.dialCode.replace('+', '').includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [countries, query]);

  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      eyebrow={t('Country code')}
      title={t('Select country')}>
      <View style={styles.search}>
        <Search size={18} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('Search country or code')}
          placeholderTextColor={colors.textPlaceholder}
          style={styles.searchInput}
          accessibilityLabel={t('Search country or code')}
        />
      </View>
      <View style={styles.list}>
        {filtered.map((item, index) => {
          const selected = item.code === country;
          return (
            <Pressable
              key={item.code}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                onSelect(item.code);
                close();
              }}
              style={({ pressed }) => [
                styles.row,
                index > 0 && styles.rowBorder,
                selected && { backgroundColor: colors.primarySofter },
                pressed && { backgroundColor: colors.beigeSoft },
              ]}>
              <AppText style={{ fontSize: 20 }}>{item.flag}</AppText>
              <AppText style={styles.name} numberOfLines={1}>
                {item.name}
              </AppText>
              <AppText style={styles.dial}>{item.dialCode}</AppText>
              {selected ? <Check size={18} color={colors.primary} /> : null}
            </Pressable>
          );
        })}
        {filtered.length === 0 ? (
          <AppText variant="small" style={{ padding: 20 }}>
            {t('No matching countries')}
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
    gap: 10,
    paddingHorizontal: 16,
    minHeight: 46,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  name: { flex: 1, fontSize: 14.5, color: colors.text },
  dial: { fontSize: 13.5, color: colors.textSecondary, fontFamily: fonts.medium },
});
