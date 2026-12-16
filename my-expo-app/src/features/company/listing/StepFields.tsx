import { View } from 'react-native';
import { AppText, SelectChip } from '@/components/ui';
import { fonts } from '@/theme';

export const multiLabel = (codes: string[], fn: (code: string) => string) =>
  codes.map(fn).join(', ');

export function Label({ children }: { children: string }) {
  return (
    <AppText style={{ fontFamily: fonts.semibold, fontSize: 15, marginBottom: 10 }}>
      {children}
    </AppText>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
  multiple,
}: {
  options: { value: T; label: string }[];
  value: T[];
  onChange: (v: T[]) => void;
  multiple?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => (
        <SelectChip
          key={o.value}
          size="sm"
          label={o.label}
          selected={value.includes(o.value)}
          onPress={() =>
            onChange(
              multiple
                ? value.includes(o.value)
                  ? value.filter((v) => v !== o.value)
                  : [...value, o.value]
                : [o.value]
            )
          }
        />
      ))}
    </View>
  );
}
