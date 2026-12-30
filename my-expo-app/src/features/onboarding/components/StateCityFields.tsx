import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Catalog } from '@/api/types';
import { InlineError, PickerSheet, SelectField } from '@/components/ui';
import { resolveIndiaCities } from '@truecasting/shared/india-districts';

/** State then City / District pickers matching web `StateCityFields`: the city list narrows to the chosen state. */
export function StateCityFields({
  cities,
  value,
  onChange,
  error,
  required = true,
}: {
  cities: Catalog['cities'];
  value: number;
  onChange: (cityId: number) => void;
  error?: string;
  required?: boolean;
}) {
  const { t } = useTranslation();
  const effectiveCities = useMemo(() => resolveIndiaCities(cities), [cities]);
  const selected = effectiveCities.find((c) => c.id === value);
  const [pickedState, setPickedState] = useState('');
  const [picker, setPicker] = useState<'state' | 'city' | null>(null);
  const stateCode = selected?.stateCode || pickedState;

  const states = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of effectiveCities) seen.set(c.stateCode, c.state);
    return [...seen]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([code, label]) => ({ value: code, label }));
  }, [effectiveCities]);

  const stateCities = useMemo(
    () =>
      effectiveCities
        .filter((c) => c.stateCode === stateCode)
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((c) => ({ value: c.id, label: c.label })),
    [effectiveCities, stateCode]
  );

  const stateLabel = states.find((s) => s.value === stateCode)?.label ?? '';
  const cityLabel = selected?.label ?? '';

  return (
    <>
      <View>
        <SelectField
          label={t('State')}
          required={required}
          value={stateLabel}
          placeholder={t('Select your state')}
          strongValue
          showChevron
          error={Boolean(error) && !stateCode}
          onPress={() => setPicker('state')}
        />
      </View>
      <View>
        <SelectField
          label={t('City / District')}
          required={required}
          value={cityLabel}
          placeholder={stateCode ? t('Select your city or district') : t('Select a state first')}
          strongValue
          showChevron
          error={Boolean(error)}
          onPress={() => setPicker(stateCode ? 'city' : 'state')}
        />
        <InlineError message={error} />
      </View>

      <PickerSheet
        visible={picker === 'state'}
        title={t('State')}
        options={states}
        value={stateCode ? [stateCode] : []}
        onChange={([code]) => {
          if (!code) return;
          setPickedState(code);
          if (selected && selected.stateCode !== code) onChange(0);
        }}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'city'}
        title={t('City / District')}
        options={stateCities}
        value={value ? [value] : []}
        onChange={([id]) => {
          if (id) onChange(id);
        }}
        onClose={() => setPicker(null)}
      />
    </>
  );
}
