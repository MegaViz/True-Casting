import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useCompany, useUpdateCompany } from '@/api/company';
import { errorMessage } from '@/api/errors';
import type { CompanyProfile } from '@/api/types';
import { CompanyStepFrame } from '@/features/onboarding/components/CompanyStepFrame';
import { AppText, Button, InlineError, LoadingState, SelectChip } from '@/components/ui';
import { HIRING_TYPES, companyInput } from '@/lib/companyInput';
import { toast } from '@/store/toast';
import { colors, fonts } from '@/theme';

/** Company sign-up step 2 of 4: "What do you hire for?" (same as the web "Your work" step). */
export default function CompanyWorkStep() {
  const company = useCompany();
  if (!company.data) return <LoadingState style={{ flex: 1 }} />;
  return <WorkForm data={company.data} />;
}

function WorkForm({ data }: { data: CompanyProfile }) {
  const { t } = useTranslation();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === '1';
  const save = useUpdateCompany();
  const [types, setTypes] = useState<string[]>(data.hiringTypes ?? []);
  const [error, setError] = useState<string | null>(null);

  const next = () => {
    if (editing) router.back();
    else router.push('/onboarding/company/preferences');
  };
  const submit = () => {
    setError(null);
    save.mutate(companyInput(data, { hiringTypes: types }), {
      onSuccess: () => {
        if (editing) toast.success(t('Company profile saved'));
        next();
      },
      onError: (e) => setError(errorMessage(e)),
    });
  };

  return (
    <CompanyStepFrame
      step={2}
      count={4}
      eyebrow={t('Set up your workspace')}
      title={t('Your work')}
      subtitle={t('Tell talent who you are and what kind of creative work you produce.')}
      allowSignOut={!editing}
      onBack={
        editing
          ? () => router.back()
          : () =>
              router.canGoBack() ? router.back() : router.replace('/onboarding/company/profile')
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
      <View style={{ gap: 4 }}>
        <AppText style={{ fontFamily: fonts.displaySemi, fontSize: 17, color: colors.ink }}>
          {t('What do you hire for?')}
        </AppText>
        <AppText style={{ fontSize: 13, color: colors.textSecondary }}>
          {t("We'll tailor talent recommendations to your work.")}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {HIRING_TYPES.map((h) => (
          <SelectChip
            key={h.value}
            label={t(h.label)}
            selected={types.includes(h.value)}
            onPress={() =>
              setTypes((cur) =>
                cur.includes(h.value) ? cur.filter((v) => v !== h.value) : [...cur, h.value]
              )
            }
          />
        ))}
      </View>
      <InlineError message={error} />
    </CompanyStepFrame>
  );
}
