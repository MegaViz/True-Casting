import { router } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { BadgeCheck, Check, Clock } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useCompany, useCompanyVerification, useSubmitVerification } from '@/api/company';
import { errorMessage } from '@/api/errors';
import { CompanyStepFrame } from '@/features/onboarding/components/CompanyStepFrame';
import {
  AppText,
  Button,
  Checkbox,
  InlineError,
  LoadingState,
  NoteBox,
  StatusBadge,
  TextField,
} from '@/components/ui';
import { longDate } from '@/lib/format';
import { gstinProblem, normalizeGstin } from '@/lib/gstin';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { colors, radius } from '@/theme';
import { UploadSlot } from '@/upload/UploadSlot';

/** Figma "Verify the company behind the brief" (company sign-up step 2 of 2). */
export default function BusinessVerification() {
  usePreventScreenCapture(); // shows the business proof being uploaded
  const { t } = useTranslation();
  const company = useCompany();
  const state = useCompanyVerification();
  const submit = useSubmitVerification();
  const [docs, setDocs] = useState<string[]>([]);
  const [authorized, setAuthorized] = useState(false);
  // null until edited, so the saved GSTIN prefills once the queries load.
  const [gstinInput, setGstinInput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const gstinValue = normalizeGstin(
    gstinInput ?? state.data?.latest?.gstin ?? company.data?.gstin ?? ''
  );
  // Hooks run before the loading return below.
  const form = useFieldErrors(
    {
      gstin: {
        label: 'GSTIN',
        rules: [
          (v: string) => {
            const problem = gstinProblem(v);
            return problem ? t(problem) : undefined;
          },
        ],
      },
    },
    { gstin: gstinValue }
  );

  if (!company.data || !state.data) return <LoadingState style={{ flex: 1 }} />;
  const status = state.data.status;
  const canSubmit = status === 'NOT_SUBMITTED' || status === 'REJECTED';
  const enter = () => router.replace('/company/dashboard');
  const gstin = normalizeGstin(gstinInput ?? state.data.latest?.gstin ?? company.data.gstin ?? '');

  const send = () => {
    // Accounts are approved by an admin after reviewing the proof, so it is required.
    // GSTIN is optional; when given it must look right before it goes to review.
    if (!form.validate()) return;
    if (docs.length === 0) return setError(t('Upload your business proof to continue.'));
    if (!authorized)
      return setError(t('Please confirm you are authorized to represent this business.'));
    setError(null);
    submit.mutate(
      { documentMediaIds: docs, ...(gstin ? { gstin } : {}) },
      { onSuccess: enter, onError: (e) => setError(errorMessage(e)) }
    );
  };

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/onboarding/company/preferences');
  };

  return (
    <CompanyStepFrame
      step={4}
      count={4}
      eyebrow={t('Business verification')}
      title={t('Verify your business')}
      subtitle={t(
        'Verification protects talent and gives your opportunities a trusted-company badge.'
      )}
      allowSignOut
      onBack={back}
      footer={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button variant="outline" label={t('Back')} onPress={back} style={{ flex: 1 }} />
          <Button
            label={t('Enter workspace')}
            loading={submit.isPending}
            onPress={canSubmit ? send : enter}
            style={{ flex: 2 }}
          />
        </View>
      }>
      {status !== 'NOT_SUBMITTED' ? (
        <View style={styles.status}>
          <View style={styles.statusIcon}>
            {status === 'VERIFIED' ? (
              <BadgeCheck size={20} color={colors.ink} />
            ) : (
              <Clock size={18} color={colors.ink} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <AppText style={{ color: '#FFF', fontSize: 16 }}>
              {status === 'VERIFIED'
                ? t('Your company is verified')
                : status === 'UNDER_REVIEW'
                  ? t('Pending approval')
                  : t('Verification was not approved')}
            </AppText>
            <AppText
              style={{
                color: colors.textOnDarkMuted,
                fontSize: 13,
                marginTop: 4,
              }}>
              {status === 'VERIFIED'
                ? t('Verified on {{date}}.', {
                    date: longDate(state.data.verifiedAt),
                  })
                : status === 'UNDER_REVIEW'
                  ? t(
                      'Submitted {{date}}. Our team reviews documents within 24 hours. You can explore talent and draft listings meanwhile; publishing and chats unlock once you are approved.',
                      { date: longDate(state.data.latest?.submittedAt) }
                    )
                  : (state.data.latest?.reason ?? t('Please upload a clearer document.'))}
            </AppText>
          </View>
          <StatusBadge status={status} />
        </View>
      ) : null}

      {canSubmit ? (
        <>
          <TextField
            label={t('GSTIN number (optional)')}
            value={gstin}
            onChangeText={setGstinInput}
            {...form.field('gstin')}
            placeholder="36ABCDE1234F1Z5"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={17}
            accessibilityLabel={t('GSTIN number (optional)')}
          />
          <UploadSlot
            kind="VERIFICATION_DOC"
            source="document"
            title={t('Upload business proof')}
            subtitle={t(
              'GST, Udyam, incorporation, Film Chamber or production-house proof · PDF or image'
            )}
            done={docs.length > 0}
            onUploaded={(media) => setDocs([media.id])}
          />
          <View style={styles.review}>
            <Check size={18} color="#1E8E4E" />
            <View style={{ flex: 1 }}>
              <AppText style={{ color: '#1E6B3E', fontSize: 14 }}>
                {t('Reviewed within 24 hours')}
              </AppText>
              <AppText
                style={{
                  color: '#3C7A55',
                  fontSize: 13,
                  lineHeight: 19,
                  marginTop: 4,
                }}>
                {t('You can explore talent and draft your first listing while we verify.')}
              </AppText>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Checkbox checked={authorized} onChange={setAuthorized} />
            <AppText style={{ flex: 1, color: colors.textSecondary, fontSize: 14 }}>
              {t("I'm authorized to represent this company.")}
            </AppText>
          </View>
        </>
      ) : (
        <NoteBox tone="beige">
          <AppText
            style={{
              color: colors.textSecondary,
              fontSize: 14,
              lineHeight: 21,
            }}>
            {status === 'UNDER_REVIEW'
              ? t(
                  'You can explore talent and draft listings meanwhile; publishing and chats unlock once you are approved.'
                )
              : t('Your verified badge is live.')}
          </AppText>
        </NoteBox>
      )}
      <InlineError message={error} />
    </CompanyStepFrame>
  );
}

const styles = StyleSheet.create({
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: 18,
  },
  statusIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  review: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: radius.md,
    backgroundColor: '#E9F6EE',
    borderWidth: 1,
    borderColor: '#CBEBD8',
  },
});
