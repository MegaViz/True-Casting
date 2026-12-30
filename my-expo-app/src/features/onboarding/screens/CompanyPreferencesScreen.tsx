import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useCatalog } from '@/api/account';
import { useCompany, useUpdateCompany } from '@/api/company';
import { errorMessage } from '@/api/errors';
import type { Catalog, CompanyProfile } from '@/api/types';
import { CompanyStepFrame } from '@/features/onboarding/components/CompanyStepFrame';
import {
  AppText,
  Button,
  Checkbox,
  InlineError,
  LoadingState,
  PickerSheet,
  SelectField,
} from '@/components/ui';
import { BUDGET_RANGES, companyInput } from '@/lib/companyInput';
import { resolveIndiaCities } from '@truecasting/shared/india-districts';
import { resolveIndiaLanguages } from '@truecasting/shared/india-languages';
import { toast } from '@/store/toast';

/** Company sign-up step 3 of 4: hiring cities, budget, languages, verified-first (web "Preferences"). */
export default function CompanyPreferencesStep() {
  const company = useCompany();
  const catalog = useCatalog();
  if (!company.data || !catalog.data) return <LoadingState style={{ flex: 1 }} />;
  return <PreferencesForm data={company.data} catalogData={catalog.data} />;
}

function PreferencesForm({ data, catalogData }: { data: CompanyProfile; catalogData: Catalog }) {
  const { t } = useTranslation();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === '1';
  const save = useUpdateCompany();
  const [picker, setPicker] = useState<null | 'cities' | 'budget' | 'languages'>(null);
  const [cityIds, setCityIds] = useState<number[]>(data.hiringCityIds ?? []);
  const [languages, setLanguages] = useState<string[]>(data.languageCodes ?? []);
  const [budget, setBudget] = useState(data.budgetRange ?? '');
  const [verifiedFirst, setVerifiedFirst] = useState(data.verifiedFirst ?? true);
  const [error, setError] = useState<string | null>(null);

  const next = () => {
    if (editing) router.back();
    else router.push('/onboarding/company/verification');
  };
  const submit = () => {
    setError(null);
    save.mutate(
      companyInput(data, {
        hiringCityIds: cityIds,
        languageCodes: languages,
        budgetRange: budget || null,
        verifiedFirst,
      }),
      {
        onSuccess: () => {
          if (editing) toast.success(t('Company profile saved'));
          next();
        },
        onError: (e) => setError(errorMessage(e)),
      }
    );
  };

  const labels = <V extends string | number>(
    ids: V[],
    options: { value: V; label: string }[]
  ): string =>
    options
      .filter((o) => ids.includes(o.value))
      .map((o) => o.label)
      .join(', ');
  const cityOptions = resolveIndiaCities(catalogData.cities)
    .map((c) => ({
      value: c.id,
      label: c.label,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const languageOptions = resolveIndiaLanguages(catalogData.languages).map((l) => ({
    value: l.code,
    label: l.label,
  }));
  const budgetOptions = BUDGET_RANGES.map((b) => ({
    value: b.value as string,
    label: t(b.label),
  }));

  return (
    <CompanyStepFrame
      step={3}
      count={4}
      eyebrow={t('Set up your workspace')}
      title={t('Preferences')}
      subtitle={t('Tell us where and how you like to hire.')}
      allowSignOut={!editing}
      onBack={
        editing
          ? () => router.back()
          : () => (router.canGoBack() ? router.back() : router.replace('/onboarding/company/work'))
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button variant="outline" label={t('Skip for now')} onPress={next} style={{ flex: 1 }} />
          <Button
            label={t('Save & continue')}
            loading={save.isPending}
            onPress={submit}
            style={{ flex: 2 }}
          />
        </View>
      }>
      <SelectField
        label={t('Primary hiring cities')}
        value={labels(cityIds, cityOptions)}
        placeholder={t('Select cities')}
        strongValue
        showChevron
        onPress={() => setPicker('cities')}
      />
      <SelectField
        label={t('Typical project budget')}
        value={labels([budget], budgetOptions)}
        placeholder={t('Select a range')}
        strongValue
        showChevron
        onPress={() => setPicker('budget')}
      />
      <SelectField
        label={t('Preferred languages')}
        value={labels(languages, languageOptions)}
        placeholder={t('Select languages')}
        strongValue
        showChevron
        onPress={() => setPicker('languages')}
      />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 4,
        }}>
        <View style={{ flex: 1 }}>
          <AppText style={{ fontSize: 14.5 }}>{t('Show verified talent first')}</AppText>
          <AppText style={{ fontSize: 12.5, opacity: 0.7 }}>
            {t('Prioritize identity-verified profiles in search')}
          </AppText>
        </View>
        <Checkbox checked={verifiedFirst} onChange={setVerifiedFirst} />
      </View>
      <InlineError message={error} />
      <PickerSheet
        visible={picker === 'cities'}
        title={t('Primary hiring cities')}
        multiple
        max={20}
        options={cityOptions}
        value={cityIds}
        onChange={setCityIds}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'budget'}
        title={t('Typical project budget')}
        options={budgetOptions}
        value={budget ? [budget] : []}
        onChange={([v]) => setBudget(v ?? '')}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'languages'}
        title={t('Preferred languages')}
        multiple
        options={languageOptions}
        value={languages}
        onChange={setLanguages}
        onClose={() => setPicker(null)}
      />
    </CompanyStepFrame>
  );
}
