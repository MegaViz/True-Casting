import { usePreventScreenCapture } from 'expo-screen-capture';
import { BadgeCheck, Clock } from '@/components/icons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useCatalog, disclosureVersion } from '@/api/account';
import { errorMessage } from '@/api/errors';
import { useGuardianConsent, useMyKyc, useSubmitKyc } from '@/api/talent';
import type { KycDocType, KycSubmission, OwnTalentProfile } from '@/api/types';
import {
  AppText,
  Card,
  Checkbox,
  InlineError,
  NoteBox,
  Segmented,
  StatusBadge,
  TextField,
} from '@/components/ui';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { colors, fonts, radius } from '@/theme';
import { UploadSlot } from '@/upload/UploadSlot';

type DocType = KycDocType;
type Subject = 'SELF' | 'GUARDIAN' | 'CHILD';

const DOC_LABEL: Record<DocType, string> = {
  AADHAAR: 'Aadhaar',
  PAN: 'PAN',
  PASSPORT: 'Passport',
  BIRTH_CERTIFICATE: 'Birth certificate',
  SCHOOL_ID: 'School ID',
};
/** A birth certificate or school ID has no number to enter (MI-14). */
const numbered = (docType: DocType) =>
  docType === 'AADHAAR' || docType === 'PAN' || docType === 'PASSPORT';

interface IdDraft {
  docType: DocType;
  last4: string;
  docMediaId: string | null;
}

const emptyDraft = (docType: DocType = 'AADHAAR'): IdDraft => ({
  docType,
  last4: '',
  docMediaId: null,
});

function latest(items: KycSubmission[] | undefined, subject: Subject) {
  return (
    items?.find((item) => item.subject === subject && item.status !== 'REJECTED') ??
    items?.find((item) => item.subject === subject) ??
    null
  );
}

/** Submitted and not rejected: no need to send again. */
const settled = (s: KycSubmission | null) => s !== null && s.status !== 'REJECTED';

function IdBlock({
  title,
  hint,
  draft,
  onChange,
  submission,
  child = false,
}: {
  title: string;
  hint: string;
  draft: IdDraft;
  onChange: (draft: IdDraft) => void;
  submission: KycSubmission | null;
  /** The child block also offers a birth certificate or school ID. */
  child?: boolean;
}) {
  const { t } = useTranslation();
  const isAadhaar = draft.docType === 'AADHAAR';
  const form = useFieldErrors(
    {
      last4: {
        label: 'Last 4 characters',
        required: numbered(draft.docType),
        rules: [
          (v: string) =>
            (isAadhaar ? /^\d{4}$/ : /^[A-Z0-9]{4}$/).test(v)
              ? undefined
              : isAadhaar
                ? 'Enter the last 4 digits of your Aadhaar.'
                : 'Enter the last 4 characters of your PAN.',
        ],
      },
    },
    { last4: numbered(draft.docType) ? draft.last4 : '' }
  );
  if (settled(submission) && submission) {
    return (
      <Card style={styles.status}>
        <View style={{ flex: 1 }}>
          <AppText style={{ fontFamily: fonts.semibold, fontSize: 16 }}>{title}</AppText>
          <AppText variant="small" style={{ marginTop: 4 }}>
            {DOC_LABEL[submission.docType]}
            {submission.idLast4 ? ` ••••${submission.idLast4}` : ''}
          </AppText>
        </View>
        <StatusBadge status={submission.status} />
      </Card>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {submission?.status === 'REJECTED' ? (
        <NoteBox>
          <AppText style={{ color: colors.primaryDeep, fontSize: 14, lineHeight: 20 }}>
            {t('Rejected: {{reason}}. Please upload again.', {
              reason: submission.reason ?? t('unclear document'),
            })}
          </AppText>
        </NoteBox>
      ) : null}
      <Segmented
        height={40}
        options={[
          ...(child
            ? [
                { value: 'BIRTH_CERTIFICATE' as const, label: t('Birth certificate') },
                { value: 'SCHOOL_ID' as const, label: t('School ID') },
              ]
            : []),
          { value: 'AADHAAR' as const, label: 'Aadhaar' },
          { value: 'PAN' as const, label: 'PAN' },
        ]}
        value={draft.docType}
        onChange={(docType) => onChange({ ...draft, docType, last4: '' })}
      />
      <UploadSlot
        kind="KYC_DOC"
        source="document"
        title={title}
        subtitle={hint}
        done={Boolean(draft.docMediaId)}
        onUploaded={(media) => onChange({ ...draft, docMediaId: media.id })}
      />
      {numbered(draft.docType) ? (
        <TextField
          label={
            draft.docType === 'AADHAAR'
              ? t('Last 4 digits of the Aadhaar')
              : t('Last 4 characters of the PAN')
          }
          required
          {...form.field('last4')}
          value={draft.last4}
          onChangeText={(v) =>
            onChange({
              ...draft,
              last4: v
                .replace(/[^0-9A-Za-z]/g, '')
                .toUpperCase()
                .slice(0, 4),
            })
          }
          keyboardType={draft.docType === 'AADHAAR' ? 'number-pad' : 'default'}
          autoCapitalize="characters"
          maxLength={4}
          placeholder={draft.docType === 'AADHAAR' ? '1234' : '123F'}
        />
      ) : null}
      {numbered(draft.docType) ? (
        <AppText variant="caption">
          {t('Use a masked Aadhaar copy if you have one. We never store the full number.')}
        </AppText>
      ) : null}
    </View>
  );
}

function validDraft(draft: IdDraft) {
  if (!draft.docMediaId) return false;
  if (!numbered(draft.docType)) return true;
  return draft.docType === 'AADHAAR'
    ? /^\d{4}$/.test(draft.last4)
    : /^[0-9A-Z]{4}$/.test(draft.last4);
}

/**
 * Figma frames 11 / 12: ID verification. Adults: Aadhaar or PAN + live selfie.
 * Minors: guardian ID, child ID, proof of relationship and consent.
 * Screenshots are blocked on this screen (Android FLAG_SECURE).
 */
export function useKycForm(profile: OwnTalentProfile) {
  usePreventScreenCapture();
  const { t } = useTranslation();
  const catalog = useCatalog();
  const kyc = useMyKyc();
  const submit = useSubmitKyc();
  const consent = useGuardianConsent();
  const minor = profile.isMinor;
  const [self, setSelf] = useState<IdDraft>(emptyDraft);
  const [selfieId, setSelfieId] = useState<string | null>(null);
  const [guardian, setGuardian] = useState<IdDraft>(emptyDraft);
  const [child, setChild] = useState<IdDraft>(() => emptyDraft('BIRTH_CERTIFICATE'));
  const [proofId, setProofId] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [idConsent, setIdConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items = kyc.data?.items;
  const subs = useMemo(
    () => ({
      SELF: latest(items, 'SELF'),
      GUARDIAN: latest(items, 'GUARDIAN'),
      CHILD: latest(items, 'CHILD'),
    }),
    [items]
  );
  const consentStatus = profile.guardianConsent?.status ?? null;
  const consentSettled = consentStatus === 'PENDING' || consentStatus === 'APPROVED';
  const done = minor
    ? settled(subs.GUARDIAN) && settled(subs.CHILD) && consentSettled
    : settled(subs.SELF);
  const busy = submit.isPending || consent.isPending;

  const send = async (): Promise<boolean> => {
    setError(null);
    if (done) return true;
    try {
      if (!minor) {
        if (!self.docMediaId) {
          setError(t('Upload a clear photo or PDF of your Aadhaar or PAN.'));
          return false;
        }
        if (!validDraft(self)) {
          setError(t('Enter the last 4 characters matching the selected document.'));
          return false;
        }
        if (!selfieId) {
          setError(t('Take a live selfie.'));
          return false;
        }
        if (!idConsent) {
          setError(t('Consent to identity verification to continue.'));
          return false;
        }
        await submit.mutateAsync({
          subject: 'SELF',
          docType: self.docType,
          idLast4: self.last4,
          docMediaIds: [self.docMediaId ?? ''],
          selfieMediaId: selfieId,
        });
        return true;
      }
      const needGuardian = !settled(subs.GUARDIAN);
      const needChild = !settled(subs.CHILD);
      if (needGuardian && !guardian.docMediaId) {
        setError(t("Upload a clear copy of the guardian's Aadhaar or PAN."));
        return false;
      }
      if (needGuardian && !validDraft(guardian)) {
        setError(t("Enter the last 4 characters of the guardian's ID."));
        return false;
      }
      if (needChild && !child.docMediaId) {
        setError(t("Upload a clear copy of the child's ID document."));
        return false;
      }
      if (needChild && !validDraft(child)) {
        setError(t("Enter the last 4 characters of the child's Aadhaar or PAN."));
        return false;
      }
      if (!consentSettled && (!proofId || !agreed)) {
        setError(t('Upload proof of relationship and accept the consent.'));
        return false;
      }
      if (needGuardian)
        await submit.mutateAsync({
          subject: 'GUARDIAN',
          docType: guardian.docType,
          idLast4: guardian.last4,
          docMediaIds: [guardian.docMediaId ?? ''],
        });
      if (needChild)
        await submit.mutateAsync({
          subject: 'CHILD',
          docType: child.docType,
          ...(numbered(child.docType) ? { idLast4: child.last4 } : {}),
          docMediaIds: [child.docMediaId ?? ''],
        });
      if (!consentSettled && proofId)
        await consent.mutateAsync({
          guardianName: profile.guardian?.name ?? '',
          relationship: profile.guardian?.relationship ?? 'PARENT',
          relationshipProofMediaId: proofId,
          consentTextVersion: disclosureVersion(catalog.data, 'GUARDIAN_CONSENT'),
        });
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  };

  const consentText = catalog.data?.disclosures.find((d) => d.code === 'GUARDIAN_CONSENT')?.text;

  const body = (
    <View style={{ gap: 16 }}>
      <Segmented
        options={[
          { value: 'adult', label: t('Adult') },
          { value: 'minor', label: t('Minor') },
        ]}
        value={minor ? 'minor' : 'adult'}
        onChange={() => setError(t('This follows the date of birth in your basic details.'))}
      />
      {!minor ? (
        <>
          <IdBlock
            title={t('Aadhaar or PAN')}
            hint={t('Upload a clear photo of either document')}
            draft={self}
            onChange={setSelf}
            submission={subs.SELF}
          />
          {!settled(subs.SELF) ? (
            <UploadSlot
              kind="SELFIE"
              source="selfie"
              title={t('Take a live selfie')}
              subtitle={t('Make sure your face is clearly visible')}
              done={Boolean(selfieId)}
              onUploaded={(media) => setSelfieId(media.id)}
            />
          ) : null}
          {!settled(subs.SELF) ? (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Checkbox checked={idConsent} onChange={setIdConsent} />
              <AppText
                style={{ flex: 1, color: colors.textSecondary, fontSize: 14, lineHeight: 21 }}>
                {t('I consent to identity verification for this account.')}
              </AppText>
            </View>
          ) : null}
          <View style={styles.badge}>
            <View style={styles.badgeIcon}>
              {subs.SELF?.status === 'PENDING' ? (
                <Clock size={18} color={colors.ink} />
              ) : (
                <BadgeCheck size={20} color={colors.ink} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <AppText style={{ color: '#FFF', fontSize: 16 }}>
                {profile.kycVerified ? t('ID Verified') : t('ID Verified badge')}
              </AppText>
              <AppText style={{ color: colors.textOnDarkMuted, fontSize: 13, marginTop: 4 }}>
                {profile.kycVerified
                  ? t('Your documents are approved')
                  : subs.SELF?.status === 'PENDING'
                    ? t('Documents under review, usually within 24 hours')
                    : t('Added after your documents are approved')}
              </AppText>
            </View>
          </View>
        </>
      ) : (
        <>
          <IdBlock
            title={t('Guardian ID')}
            hint={t('Aadhaar or PAN')}
            draft={guardian}
            onChange={setGuardian}
            submission={subs.GUARDIAN}
          />
          <IdBlock
            title={t("Child's birth certificate or school ID")}
            hint={t('Birth certificate, school ID, Aadhaar or PAN')}
            draft={child}
            onChange={setChild}
            submission={subs.CHILD}
            child
          />
          {consentSettled && consentStatus ? (
            <Card style={styles.status}>
              <AppText style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 16 }}>
                {t('Guardian consent')}
              </AppText>
              <StatusBadge status={consentStatus} />
            </Card>
          ) : (
            <>
              {consentStatus === 'REJECTED' ? (
                <NoteBox>
                  <AppText style={{ color: colors.primaryDeep, fontSize: 14 }}>
                    {t('Rejected: {{reason}}. Please upload again.', {
                      reason: profile.guardianConsent?.reason ?? t('unclear document'),
                    })}
                  </AppText>
                </NoteBox>
              ) : null}
              <UploadSlot
                kind="KYC_DOC"
                source="document"
                title={t('Proof of relationship')}
                subtitle={t('Birth certificate or another document naming the parent')}
                done={Boolean(proofId)}
                onUploaded={(media) => setProofId(media.id)}
              />
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Checkbox checked={agreed} onChange={setAgreed} />
                <AppText
                  style={{ flex: 1, color: colors.textSecondary, fontSize: 14, lineHeight: 21 }}>
                  {consentText ??
                    t(
                      'I consent to create and manage this profile as the parent or legal guardian.'
                    )}
                </AppText>
              </View>
            </>
          )}
          <NoteBox tone="beige">
            <AppText style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 21 }}>
              {t(
                'The profile stays hidden until consent is accepted. All chats go to the guardian.'
              )}
            </AppText>
          </NoteBox>
        </>
      )}
      <InlineError message={error} />
    </View>
  );

  return { body, send, done, busy, loading: kyc.isPending };
}

const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: 14,
  },
  badgeIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
