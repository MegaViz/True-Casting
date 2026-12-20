import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { newId } from '@/api/client';
import { errorMessage, isApiError } from '@/api/errors';
import { useApply, useListingDetail, useTalentMe } from '@/api/talent';
import type { ListingDetail, ListingRole } from '@/api/types';
import { Check, Upload, Video } from '@/components/icons';
import {
  AnimatedProgressBar,
  AppText,
  Button,
  Card,
  Checkbox,
  FadeInView,
  Footer,
  Header,
  InlineError,
  NoteBox,
  QueryView,
  Radio,
  RemoteAvatar,
  ScalePressable,
  Screen,
  ScrollBody,
  Tag,
  TextField,
  Toggle,
} from '@/components/ui';
import { VideoPlayer } from '@/components/ui/VideoPlayer';
import { AuditionSteps } from '@/features/applications/AuditionSteps';
import { ageRange, genderLabel, rolePay } from '@/features/listings/present';
import { castingAttachment } from '@/features/talent/attachments';
import { paiseToInput, toPaise } from '@/lib/format';
import { useFieldErrors } from '@/lib/useFieldErrors';
import { toast } from '@/state/toast';
import { colors, fonts, radius } from '@/theme';
import { pickVideo } from '@/upload/pickers';
import { useUpload } from '@/upload/useUpload';
import { length } from '@truecasting/validation';

/** Casting call apply flow (PRD §4.2): role, quote, pitch, negotiation, audition, disclosures. */
export default function ApplyScreen() {
  const { listingId } = useLocalSearchParams<{ listingId: string }>();
  const { t } = useTranslation();
  const query = useListingDetail(listingId);
  return (
    <Screen>
      <Header title={t('Apply')} />
      <QueryView query={query}>{(listing) => <ApplyForm listing={listing} />}</QueryView>
    </Screen>
  );
}

function ApplyForm({ listing }: { listing: ListingDetail }) {
  const { t } = useTranslation();
  const me = useTalentMe();
  const apply = useApply();
  const audition = useUpload('AUDITION');
  const idempotencyKey = useRef(newId());
  const roles = useMemo(() => {
    const applied = new Set(listing.myApplication.map((a) => a.roleId));
    return listing.roles.filter((r) => !applied.has(r.id));
  }, [listing]);
  const [roleId, setRoleId] = useState<string | null>(
    roles.length === 1 ? (roles[0]?.id ?? null) : null
  );
  const role: ListingRole | undefined = roles.find((r) => r.id === roleId);
  const [quote, setQuote] = useState(paiseToInput(role?.payPaise));
  const [pitch, setPitch] = useState('');
  const [negotiate, setNegotiate] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [sceneOk, setSceneOk] = useState(false);
  const [guardianOk, setGuardianOk] = useState(false);
  const [localVideo, setLocalVideo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      amount: { label: 'Preferred amount', required: negotiate },
      reason: {
        label: 'Reason',
        required: negotiate,
        rules: [length('Reason', { min: 5, max: 500 })],
      },
    },
    { amount: negotiate ? amount : '', reason: negotiate ? reason : '' }
  );

  const scene = listing.disclosureTexts.scene;
  const needsScene = Boolean(scene) || listing.disclosures.sceneCodes.length > 0;
  const needsGuardian = Boolean(role?.isChildRole);
  const auditionMedia = audition.state.status === 'done' ? audition.state.media : null;
  const auditionStatus =
    audition.state.status === 'uploading'
      ? 'UPLOADING'
      : audition.state.status === 'failed'
        ? 'FAILED'
        : auditionMedia
          ? 'UPLOADED'
          : 'NONE';

  const record = async (source: 'camera' | 'library') => {
    const file = await pickVideo({
      source,
      maxDurationSeconds: audition.limit?.maxDurationSeconds ?? 180,
    });
    if (!file) return;
    setLocalVideo(file.uri);
    await audition.start(file);
  };

  const submit = () => {
    setError(null);
    if (!role) return setError(t('Choose a role to apply for.'));
    if (role.auditionRequired && !auditionMedia)
      return setError(t('This role needs an audition video.'));
    if (needsScene && !sceneOk) return setError(t('Accept the scene and content disclosure.'));
    if (needsGuardian && !guardianOk) return setError(t('Acknowledge the on-set guardian notice.'));
    if (!form.validate()) return;
    const requested = toPaise(amount);
    apply.mutate(
      {
        listingId: listing.id,
        roleId: role.id,
        quotePaise: toPaise(quote) ?? undefined,
        pitch: pitch.trim() || undefined,
        auditionMediaId: auditionMedia?.id,
        negotiation:
          negotiate && requested ? { requestedPaise: requested, reason: reason.trim() } : undefined,
        disclosures: {
          scene: needsScene ? (scene?.version ?? 1) : undefined,
          guardianNotice: needsGuardian || undefined,
        },
        idempotencyKey: idempotencyKey.current,
      },
      {
        onSuccess: (application) => {
          toast.success(t('Application submitted'));
          router.replace(`/application/${application.id}`);
        },
        onError: (e) => {
          if (!(isApiError(e) && form.setServerErrors(e.fieldErrors))) setError(errorMessage(e));
        },
      }
    );
  };

  const profile = me.data;

  return (
    <>
      <ScrollBody contentContainerStyle={{ paddingTop: 8, gap: 18 }}>
        <FadeInView distance={8}>
          <AppText style={styles.title}>{listing.title}</AppText>
        </FadeInView>
        <Card style={styles.profileRow}>
          <RemoteAvatar
            media={profile?.profilePhoto}
            name={profile?.displayName ?? '?'}
            size={44}
            rounded={22}
          />
          <View style={{ flex: 1 }}>
            <AppText style={{ fontSize: 15, fontFamily: fonts.semibold }}>
              {profile?.stageName || profile?.displayName}
            </AppText>
            <AppText style={{ color: colors.textSecondary, fontSize: 13, marginTop: 2 }}>
              {profile
                ? t('Casting profile: {{items}} attached', { items: castingAttachment(profile) })
                : t('Casting profile attached')}
            </AppText>
          </View>
          <Check size={20} color={colors.primary} />
        </Card>

        <View>
          <AppText style={styles.label}>{t('Role')}</AppText>
          <View style={{ gap: 10 }}>
            {roles.map((r) => (
              <ScalePressable
                key={r.id}
                scaleTo={0.985}
                accessibilityRole="radio"
                accessibilityState={{ selected: roleId === r.id }}
                onPress={() => {
                  setRoleId(r.id);
                  setQuote(paiseToInput(r.payPaise));
                  setError(null);
                }}
                style={[styles.role, roleId === r.id && styles.roleOn]}>
                <Radio selected={roleId === r.id} />
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontFamily: fonts.semibold, fontSize: 16 }}>{r.title}</AppText>
                  <AppText variant="small">
                    {[genderLabel(r.gender), ageRange(r.ageMin, r.ageMax), rolePay(r)]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                </View>
                {r.auditionRequired ? (
                  <Tag label={t('Audition')} tone="shortlisted" size="xs" />
                ) : null}
              </ScalePressable>
            ))}
            {roles.length === 0 ? (
              <AppText variant="small">{t('You have applied to every role here.')}</AppText>
            ) : null}
          </View>
        </View>

        <TextField
          label={role?.payUnit === 'DAY' ? t('My quote (₹ per day)') : t('My quote (₹)')}
          value={quote ? `₹${quote}` : ''}
          onChangeText={(v) => {
            const paise = toPaise(v);
            setQuote(paise ? paiseToInput(paise) : '');
            setError(null);
          }}
          keyboardType="number-pad"
        />
        <TextField
          label={t('Pitch')}
          multiline
          value={pitch}
          onChangeText={(v) => {
            setPitch(v);
            setError(null);
          }}
          maxLength={1000}
          placeholder={t("I'm available for all shoot dates and speak fluent Telugu.")}
        />

        <Card style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <AppText style={{ fontSize: 16, fontFamily: fonts.semibold }}>
                {t('Not happy with the budget?')}
              </AppText>
              <AppText variant="small">{t('Request a different amount with a reason.')}</AppText>
            </View>
            <Toggle
              value={negotiate}
              onChange={(v) => {
                setNegotiate(v);
                setError(null);
              }}
            />
          </View>
          {negotiate ? (
            <>
              <TextField
                label={t('Your preferred amount (₹)')}
                required
                {...form.field('amount')}
                value={amount ? `₹${amount}` : ''}
                onChangeText={(v) => {
                  const paise = toPaise(v);
                  setAmount(paise ? paiseToInput(paise) : '');
                  setError(null);
                }}
                keyboardType="number-pad"
              />
              <TextField
                label={t('Why this amount? *')}
                required
                {...form.field('reason')}
                multiline
                value={reason}
                onChangeText={(v) => {
                  setReason(v);
                  setError(null);
                }}
                maxLength={500}
              />
            </>
          ) : null}
        </Card>

        <View>
          <AppText style={styles.label}>
            {role?.auditionRequired
              ? t('Audition video (required)')
              : t('Audition video (optional)')}
          </AppText>
          {role?.auditionInstructions ? (
            <AppText variant="small" style={{ marginBottom: 10 }}>
              {role.auditionInstructions}
            </AppText>
          ) : null}
          {localVideo ? (
            <VideoPlayer uri={localVideo} height={220} style={{ marginBottom: 12 }} />
          ) : null}
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button
              label={localVideo ? t('Retake') : t('Record')}
              variant="dark"
              size="md"
              style={{ flex: 1 }}
              icon={<Video size={18} color="#FFF" />}
              disabled={audition.state.status === 'uploading'}
              onPress={() => void record('camera')}
            />
            <Button
              label={t('Upload')}
              variant="outline"
              size="md"
              style={{ flex: 1 }}
              icon={<Upload size={18} color={colors.text} />}
              disabled={audition.state.status === 'uploading'}
              onPress={() => void record('library')}
            />
          </View>
          {auditionStatus !== 'NONE' ? (
            <View style={{ marginTop: 12, gap: 8 }}>
              <AuditionSteps status={auditionStatus} />
              {audition.state.status === 'uploading' ? (
                <View style={{ gap: 6 }}>
                  <AnimatedProgressBar progress={(audition.percent ?? 0) / 100} height={5} />
                  <AppText variant="small">
                    {t('Uploading {{percent}}%', { percent: audition.percent })}
                  </AppText>
                </View>
              ) : null}
              {audition.state.status === 'failed' ? (
                <Button
                  label={t('Retry upload')}
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  onPress={() => void audition.retry()}
                />
              ) : null}
            </View>
          ) : null}
        </View>

        {needsScene ? (
          <NoteBox>
            <AppText style={{ fontFamily: fonts.semibold, color: '#5B4A50' }}>
              {t('Scene and content disclosure')}
            </AppText>
            {scene ? <AppText style={styles.disc}>{scene.text}</AppText> : null}
            {listing.disclosures.contentDisclosure ? (
              <AppText style={styles.disc}>{listing.disclosures.contentDisclosure}</AppText>
            ) : null}
            <Pressable style={styles.ack} onPress={() => setSceneOk((v) => !v)}>
              <Checkbox checked={sceneOk} onChange={setSceneOk} />
              <AppText style={{ flex: 1, color: '#5B4A50' }}>
                {t('I have read the scene and content disclosure.')}
              </AppText>
            </Pressable>
          </NoteBox>
        ) : null}
        {needsGuardian ? (
          <NoteBox tone="beige">
            <AppText style={{ fontFamily: fonts.semibold }}>{t('Guardian on set')}</AppText>
            <AppText style={[styles.disc, { color: colors.textSecondary }]}>
              {listing.disclosureTexts.guardianNotice?.text ??
                t('A parent or legal guardian must accompany the child on set at all times.')}
            </AppText>
            <Pressable style={styles.ack} onPress={() => setGuardianOk((v) => !v)}>
              <Checkbox checked={guardianOk} onChange={setGuardianOk} />
              <AppText style={{ flex: 1, color: colors.textSecondary }}>
                {t('I will accompany the child on set.')}
              </AppText>
            </Pressable>
          </NoteBox>
        ) : null}
        <InlineError message={error} />
      </ScrollBody>
      <Footer>
        <Button
          label={t('Submit application')}
          arrow
          loading={apply.isPending}
          disabled={roles.length === 0 || audition.state.status === 'uploading'}
          onPress={submit}
        />
      </Footer>
    </>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.displayBold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.4,
    color: colors.ink,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  label: { fontFamily: fonts.semibold, fontSize: 14, marginBottom: 8 },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  roleOn: { borderColor: colors.primary, backgroundColor: colors.primarySofter },
  disc: { color: '#5B4A50', fontSize: 13.5, lineHeight: 20, marginTop: 6 },
  ack: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 12 },
});
