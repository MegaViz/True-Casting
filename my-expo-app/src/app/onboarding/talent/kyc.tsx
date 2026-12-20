import { router, useLocalSearchParams } from 'expo-router';
import { ShieldCheck } from '@/components/icons';
import { useTranslation } from 'react-i18next';

import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { LoadingState } from '@/components/ui';
import { useKycForm } from '@/features/onboarding/KycForm';
import { useTalentStep } from '@/features/onboarding/talentSteps';
import type { OwnTalentProfile } from '@/api/types';
import { toast } from '@/state/toast';

function KycStep({ profile, editing }: { profile: OwnTalentProfile; editing: boolean }) {
  const { t } = useTranslation();
  const step = useTalentStep('kyc');
  const form = useKycForm(profile);
  const leave = () => (editing ? router.back() : router.replace('/home'));

  return (
    <OnboardingLayout
      stepIndex={step.index}
      stepCount={step.count}
      number={step.number}
      icon={ShieldCheck}
      title={t('ID verification')}
      subtitle={t('A verified identity builds trust with every application.')}
      allowSignOut={!editing}
      ctaLabel={form.done ? t('Done') : editing ? t('Submit for review') : t('Finish profile')}
      ctaLoading={form.busy}
      onContinue={async () => {
        const wasDone = form.done;
        if (await form.send()) {
          if (!wasDone) toast.success(t('Submitted. We review documents within 24 hours.'));
          leave();
        }
      }}>
      {form.loading ? <LoadingState /> : form.body}
    </OnboardingLayout>
  );
}

/** Figma frames 11–12 (also reachable from Settings → Identity verification with ?edit=1). */
export default function Kyc() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const step = useTalentStep('kyc');
  const profile = step.profile.data;
  if (!profile) return <LoadingState style={{ flex: 1 }} />;
  return <KycStep profile={profile} editing={edit === '1'} />;
}
