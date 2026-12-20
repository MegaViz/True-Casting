import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { catalogLookups, useAppConfig, useCatalog, useMe } from '@/api/account';
import { useListingAction, useListingPreview } from '@/api/company';
import { errorMessage } from '@/api/errors';
import type { Listing } from '@/api/types';
import { useSession } from '@/auth/session';
import { ClipboardList, Eye, FileText, IndianRupee } from '@/components/icons';
import { OnboardingLayout } from '@/components/layout/OnboardingLayout';
import { InlineError, PickerSheet } from '@/components/ui';
import { env } from '@/config/env';
import { guardRedirect } from '@/navigation/guard';
import { BasicsStep } from '@/features/company/components/listing-editor/BasicsStep';
import { RequirementsStep } from '@/features/company/components/listing-editor/RequirementsStep';
import { BudgetStep } from '@/features/company/components/listing-editor/BudgetStep';
import { PreviewStep } from '@/features/company/components/listing-editor/PreviewStep';
import {
  useListingDraft,
  type ListingPicker,
} from '@/features/company/components/listing-editor/useListingDraft';

const STEP_TITLES = ['Basics', 'Requirements', 'Budget and publish', 'Preview'];

export function ListingEditor({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const submit = useListingAction(listing.id, 'submit');
  const collab = listing.type === 'COLLAB';
  const status = useSession((session) => session.status);
  const me = useMe(status === 'signedIn').data;
  const config = useAppConfig().data;
  const canStay =
    status === 'signedIn' &&
    !guardRedirect({
      area: 'company',
      path: `/company/listing/${listing.id}/edit`,
      status,
      me,
      config,
      platform: Platform.OS,
      appVersion: env.appVersion,
    });
  const owner = me?.companyRole !== 'MEMBER';
  const {
    d,
    set,
    step,
    error,
    setError,
    busy: saving,
    saveStep,
    back,
  } = useListingDraft(listing, owner, canStay);
  const preview = useListingPreview(step === 3 ? listing.id : undefined);
  const [asci, setAsci] = useState(false);
  const [picker, setPicker] = useState<ListingPicker | null>(null);

  const problemList = Object.values(preview.data?.problems ?? {});

  const onContinue = () => {
    if (step < 3) return void saveStep();
    if (!preview.data || submit.isPending) return;
    if (problemList.length > 0) return setError(t('Fix the items above before submitting.'));
    if (collab && !asci) return setError(t('Confirm the ASCI disclosure guidelines.'));
    submit.mutate(undefined, {
      onSuccess: () => router.replace(`/company/listing/${listing.id}/submitted`),
      onError: (e) => setError(errorMessage(e)),
    });
  };

  const icons = [FileText, ClipboardList, IndianRupee, Eye];
  const busy = saving || submit.isPending;
  const stepProps = { d, set, collab, lookups, setPicker };

  return (
    <OnboardingLayout
      stepIndex={step}
      stepCount={4}
      number={`0${step + 1}`}
      icon={icons[step] ?? FileText}
      title={t(STEP_TITLES[step] ?? '')}
      subtitle={
        step === 3
          ? t('Check everything once more. Our team reviews within 24 hours.')
          : collab
            ? t('Brand Collab')
            : t('Casting Call')
      }
      onBack={step > 0 ? back : undefined}
      ctaLabel={step === 3 ? t('Submit for review') : t('Save and continue')}
      ctaLoading={busy}
      ctaDisabled={step === 3 && (!preview.data || problemList.length > 0)}
      onContinue={onContinue}>
      {step === 0 ? <BasicsStep {...stepProps} /> : null}
      {step === 1 ? <RequirementsStep {...stepProps} /> : null}
      {step === 2 ? <BudgetStep {...stepProps} owner={owner} /> : null}
      {step === 3 ? (
        <PreviewStep
          listing={preview.data}
          lookups={lookups}
          collab={collab}
          asci={asci}
          setAsci={(value) => {
            setError(null);
            setAsci(value);
          }}
          problemList={problemList}
          error={preview.error}
          refetch={() => void preview.refetch()}
        />
      ) : null}
      <InlineError message={error} />

      <PickerSheet
        visible={picker === 'categories'}
        title={t('Talent categories')}
        multiple
        max={10}
        options={(catalog.data?.categories ?? [])
          .filter((c) => c.kind === 'TALENT')
          .map((c) => ({ value: c.code, label: c.label }))}
        value={d.categoryCodes}
        onChange={(v) => set({ categoryCodes: v })}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'languages'}
        title={t('Languages')}
        multiple
        max={10}
        options={(catalog.data?.languages ?? []).map((l) => ({ value: l.code, label: l.label }))}
        value={d.languageCodes}
        onChange={(v) => set({ languageCodes: v })}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'cities'}
        title={t('Cities')}
        multiple
        max={20}
        options={(catalog.data?.cities ?? []).map((c) => ({ value: c.id, label: c.label }))}
        value={d.cityIds}
        onChange={(v) => set({ cityIds: v })}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'niches'}
        title={t('Niche')}
        multiple
        max={10}
        options={(catalog.data?.niches ?? []).map((n) => ({ value: n.code, label: n.label }))}
        value={d.nicheCodes}
        onChange={(v) => set({ nicheCodes: v })}
        onClose={() => setPicker(null)}
      />
      <PickerSheet
        visible={picker === 'scenes'}
        title={t('Scene disclosures')}
        multiple
        options={(catalog.data?.sceneComfortOptions ?? []).map((n) => ({
          value: n.code,
          label: n.label,
        }))}
        value={d.sceneCodes}
        onChange={(v) => set({ sceneCodes: v })}
        onClose={() => setPicker(null)}
      />
    </OnboardingLayout>
  );
}
