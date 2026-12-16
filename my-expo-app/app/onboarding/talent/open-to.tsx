import { Search } from '@/components/icons';
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useSaveInterests } from '@/api/talent';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { LoadingState, SelectChip } from '@/components/ui';
import type { Catalog, OwnTalentProfile } from '@/api/types';
import { useTalentStep } from '@/features/onboarding/talentSteps';

/**
 * Figma frames 8 / 15: "What are you open to?" → interests (shown as badges
 * on the profile and used to personalise the feed). Options come from the
 * admin-managed catalog.
 */
function OpenToForm({ profile, catalog }: { profile: OwnTalentProfile; catalog: Catalog }) {
  const { t } = useTranslation();
  const editing = useLocalSearchParams<{ edit?: string }>().edit === '1';
  const step = useTalentStep('open-to');
  const save = useSaveInterests();
  const [selected, setSelected] = useState<string[]>(profile.interestCodes);

  const toggle = (code: string) =>
    setSelected((current) =>
      current.includes(code)
        ? current.filter((c) => c !== code)
        : current.length >= 15
          ? current
          : [...current, code]
    );

  return (
    <OnboardingLayout
      stepIndex={step.index}
      stepCount={step.count}
      number={step.number}
      icon={Search}
      title={t('What are you open to?')}
      subtitle={t('Pick the opportunities you want to discover.')}
      allowSignOut={!editing}
      ctaDisabled={selected.length === 0}
      ctaLabel={editing ? t('Save changes') : undefined}
      ctaLoading={save.isPending}
      onContinue={() =>
        save.mutate(
          { interestCodes: selected },
          { onSuccess: () => (editing ? router.back() : step.next()) }
        )
      }>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {catalog.interests.map((interest) => (
          <SelectChip
            key={interest.code}
            label={interest.label}
            selected={selected.includes(interest.code)}
            onPress={() => toggle(interest.code)}
          />
        ))}
      </View>
    </OnboardingLayout>
  );
}

export default function OpenTo() {
  const step = useTalentStep('open-to');
  if (!step.profile.data || !step.catalog.data) return <LoadingState style={{ flex: 1 }} />;
  return <OpenToForm profile={step.profile.data} catalog={step.catalog.data} />;
}
