import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarDays } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';

/** "DD/MM/YYYY" text → ISO "YYYY-MM-DD" (null when incomplete or invalid). */
export function parseDayMonthYear(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [, d, m, y] = match;
  const iso = `${y}-${m}-${d}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

function toText(iso: string | null | undefined) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : '';
}

function toDate(iso: string | null | undefined, fallback?: Date): Date {
  if (iso && /^\d{4}-\d{2}-\d{2}/.test(iso)) {
    const parsed = new Date(`${iso.slice(0, 10)}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallback ?? new Date();
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function mask(raw: string) {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Date field with native Android Material calendar dialog / iOS wheel + manual DD/MM/YYYY fallback. */
export function DateField({
  label,
  value,
  onChange,
  containerStyle,
  error,
  required,
  onBlur,
  minimumDate,
  maximumDate,
}: {
  label: string;
  value: string | null;
  onChange: (iso: string | null) => void;
  containerStyle?: StyleProp<ViewStyle>;
  error?: boolean | string;
  required?: boolean;
  onBlur?: () => void;
  minimumDate?: Date;
  maximumDate?: Date;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(toText(value));
  const [iosOpen, setIosOpen] = useState(false);
  const [draftDate, setDraftDate] = useState(() => toDate(value, maximumDate ?? minimumDate));

  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    // External change (form reset): show it unless the typed text already matches.
    setSeen(value);
    if (parseDayMonthYear(text) !== value) setText(toText(value));
  }

  const applyPicked = (picked: Date) => {
    const iso = toIsoDate(picked);
    setText(toText(iso));
    setSeen(iso);
    onChange(iso);
  };

  const openPicker = () => {
    const initial = toDate(
      value,
      maximumDate && maximumDate < new Date() ? maximumDate : minimumDate
    );
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: initial,
        mode: 'date',
        minimumDate,
        maximumDate,
        onChange: (event, picked) => {
          if (event.type === 'set' && picked) applyPicked(picked);
        },
      });
      return;
    }
    setDraftDate(initial);
    setIosOpen(true);
  };

  return (
    <>
      <TextField
        label={label}
        value={text}
        placeholder={t('DD/MM/YYYY')}
        keyboardType="number-pad"
        maxLength={10}
        containerStyle={containerStyle}
        accessibilityHint={t('Day, month and year')}
        error={error}
        required={required}
        onBlur={onBlur}
        style={error ? { color: colors.primary } : undefined}
        onChangeText={(raw) => {
          const next = mask(raw);
          const iso = parseDayMonthYear(next);
          setText(next);
          setSeen(iso);
          onChange(iso);
        }}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Open calendar picker')}
            hitSlop={10}
            onPress={openPicker}
            style={{ padding: 6 }}>
            <CalendarDays size={20} color={colors.textSecondary} />
          </Pressable>
        }
      />
      {Platform.OS !== 'android' ? (
        <BottomSheet visible={iosOpen} onClose={() => setIosOpen(false)}>
          <View style={{ padding: 20, gap: 16 }}>
            <AppText variant="h2">{label}</AppText>
            <DateTimePicker
              value={draftDate}
              mode="date"
              display="spinner"
              minimumDate={minimumDate}
              maximumDate={maximumDate}
              onChange={(_, picked) => {
                if (picked) setDraftDate(picked);
              }}
            />
            <Button
              label={t('Confirm')}
              onPress={() => {
                applyPicked(draftDate);
                setIosOpen(false);
              }}
            />
          </View>
        </BottomSheet>
      ) : null}
    </>
  );
}
