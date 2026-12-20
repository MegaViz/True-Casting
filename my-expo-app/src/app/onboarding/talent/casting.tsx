import type { Catalog, OwnTalentProfile } from '@/api/types';
import { router, useLocalSearchParams } from 'expo-router';
import { Clapperboard } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { catalogLookups } from '@/api/account';
import { errorMessage, isApiError } from '@/api/errors';
import { useAttachMedia, useSaveCasting } from '@/api/talent';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import {
  AppText,
  Card,
  InlineError,
  LoadingState,
  PickerSheet,
  SelectChip,
  SelectField,
  TextField,
  Toggle,
} from '@/components/ui';
import { TRAVEL_SKILL, useTalentStep } from '@/features/onboarding/talentSteps';
import { isSocialPostUrl } from '@/lib/socialLinks';
import { useFieldErrors } from '@/lib/useFieldErrors';
import { number } from '@truecasting/validation';
import { toast } from '@/state/toast';
import { colors, fonts } from '@/theme';
import { UploadSlot } from '@/upload/UploadSlot';

const PHOTO_SLOTS = ['Close-up', 'Mid-shot', 'Full-length'];
const num = (text: string) => text.replace(/[^\d]/g, '');

/** Figma frame 16: casting details. */
function CastingForm({ profile, catalog }: { profile: OwnTalentProfile; catalog: Catalog }) {
  const { t } = useTranslation();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === '1';
  const step = useTalentStep('casting');
  const save = useSaveCasting();
  const attach = useAttachMedia();
  const initial = profile.casting;
  const [height, setHeight] = useState(initial?.heightCm ? String(initial.heightCm) : '');
  const [bodyType, setBodyType] = useState<string | null>(initial?.bodyType ?? null);
  const [showreelUrl, setShowreelUrl] = useState(initial?.showreelUrl ?? '');
  const [bodyOpen, setBodyOpen] = useState(false);
  const [ageFrom, setAgeFrom] = useState(initial?.screenAgeMin ? String(initial.screenAgeMin) : '');
  const [ageTo, setAgeTo] = useState(initial?.screenAgeMax ? String(initial.screenAgeMax) : '');
  const [travel, setTravel] = useState(initial?.skills.includes(TRAVEL_SKILL) ?? false);
  const [comfort, setComfort] = useState<string[]>(initial?.sceneComfortCodes ?? []);
  const [error, setError] = useState<string | null>(null);

  const lookups = catalogLookups(catalog);
  const photos = profile.media.castingPhotos;
  const hasShowreel = profile.media.showreel.some((m) => Boolean(m.media));
  const age = number('Screen age', { min: 1, max: 100, integer: true });
  const form = useFieldErrors(
    {
      height: {
        label: 'Height',
        required: true,
        rules: [number('Height', { min: 50, max: 250, integer: true })],
      },
      bodyType: { label: 'Body type', required: true },
      ageFrom: { label: 'Screen age from', required: true, rules: [age] },
      ageTo: {
        label: 'Screen age to',
        required: true,
        rules: [
          age,
          (v: string) =>
            ageFrom && Number(v) < Number(ageFrom)
              ? 'Must be the same as or higher than the starting age.'
              : undefined,
        ],
      },
      showreelUrl: {
        label: 'Showreel link',
        rules: [
          (v: string) =>
            isSocialPostUrl(v)
              ? undefined
              : 'Use a YouTube, Instagram or Facebook link that starts with https://',
        ],
      },
    },
    {
      height,
      bodyType: bodyType ?? '',
      ageFrom,
      ageTo,
      showreelUrl: hasShowreel ? '' : showreelUrl,
    }
  );

  const submit = () => {
    setError(null);
    if (!form.validate()) return;
    const heightCm = Number(height);
    const min = Number(ageFrom);
    const max = Number(ageTo);
    if (!bodyType) return;
    if (photos.filter((p) => p.media).length < 3)
      return setError(t('Add all three photos (close-up, mid-shot and full-length).'));
    const reelLink = showreelUrl.trim();
    const others = (profile.casting?.skills ?? []).filter((s) => s !== TRAVEL_SKILL);
    save.mutate(
      {
        heightCm,
        bodyType,
        screenAgeMin: min,
        screenAgeMax: max,
        sceneComfortCodes: comfort,
        sceneComfortConfirmed: true,
        skills: travel ? [...others, TRAVEL_SKILL] : others,
        dayRatePaise: profile.casting?.dayRatePaise ?? null,
        showreelUrl: reelLink || null,
      },
      {
        onSuccess: () => {
          if (editing) {
            toast.success(t('Casting profile saved'));
            router.back();
          } else step.next();
        },
        onError: (e) => {
          if (!(isApiError(e) && form.setServerErrors(e.fieldErrors))) setError(errorMessage(e));
        },
      }
    );
  };

  const city = lookups.city(profile.cityId);

  return (
    <OnboardingLayout
      stepIndex={step.index}
      stepCount={step.count}
      number={step.number}
      icon={Clapperboard}
      title={t('Casting details')}
      subtitle={t('Help casting teams see where you fit.')}
      allowSignOut={!editing}
      ctaLabel={editing ? t('Save changes') : t('Continue')}
      ctaLoading={save.isPending}
      onContinue={submit}>
      <View style={{ gap: 16 }}>
        <View style={styles.row}>
          <TextField
            label={t('Height (cm)')}
            required
            {...form.field('height')}
            value={height}
            onChangeText={(v) => {
              setHeight(num(v).slice(0, 3));
              setError(null);
            }}
            placeholder="165"
            keyboardType="number-pad"
            containerStyle={{ flex: 1 }}
          />
          <SelectField
            label={t('Body type')}
            required
            error={form.errors.bodyType}
            value={bodyType ? lookups.bodyType(bodyType) : ''}
            placeholder={t('Select')}
            strongValue
            showChevron
            onPress={() => {
              setError(null);
              setBodyOpen(true);
            }}
            containerStyle={{ flex: 1 }}
          />
        </View>
        <View style={styles.row}>
          <TextField
            label={t('Screen age from')}
            required
            {...form.field('ageFrom')}
            value={ageFrom}
            onChangeText={(v) => {
              setAgeFrom(num(v).slice(0, 3));
              setError(null);
            }}
            placeholder="20"
            keyboardType="number-pad"
            containerStyle={{ flex: 1 }}
          />
          <TextField
            label={t('Screen age to')}
            required
            {...form.field('ageTo')}
            value={ageTo}
            onChangeText={(v) => {
              setAgeTo(num(v).slice(0, 3));
              setError(null);
            }}
            placeholder="28"
            keyboardType="number-pad"
            containerStyle={{ flex: 1 }}
          />
        </View>
        <Card style={styles.travel}>
          <View style={{ flex: 1 }}>
            <AppText style={{ fontSize: 15, fontFamily: fonts.medium }}>
              {t('Willing to travel')}
            </AppText>
            <AppText style={{ fontSize: 12.5, color: colors.textSecondary, marginTop: 3 }}>
              {city
                ? t('For shoots outside {{city}}', { city })
                : t('For shoots outside your city')}
            </AppText>
          </View>
          <Toggle value={travel} onChange={setTravel} />
        </Card>

        <AppText style={styles.section}>{t('Photos without heavy filters')}</AppText>
        <View style={styles.row}>
          {PHOTO_SLOTS.map((label, position) => (
            <UploadSlot
              key={label}
              kind="CASTING_PHOTO"
              source="image"
              compact
              title={t(label)}
              done={photos.some(
                (p) => (p.position === position || p.position === position + 1) && Boolean(p.media)
              )}
              style={{ flex: 1 }}
              onUploaded={async (media) => {
                setError(null);
                try {
                  await attach.mutateAsync({
                    slot: 'CASTING_PHOTO',
                    position,
                    mediaId: media.id,
                  });
                } catch (e) {
                  setError(errorMessage(e));
                }
              }}
            />
          ))}
        </View>
        <UploadSlot
          kind="SHOWREEL"
          source="video"
          title={t('Showreel or intro video')}
          subtitle={t('Upload an MP4 (optional)')}
          done={hasShowreel}
          onUploaded={async (media) => {
            setError(null);
            try {
              await attach.mutateAsync({ slot: 'SHOWREEL', position: 0, mediaId: media.id });
            } catch (e) {
              setError(errorMessage(e));
            }
          }}
        />
        {!hasShowreel ? (
          <TextField
            label={t('Or paste a link')}
            {...form.field('showreelUrl')}
            value={showreelUrl}
            onChangeText={(v) => {
              setShowreelUrl(v);
              setError(null);
            }}
            placeholder="https://youtube.com/watch?v=..."
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
        ) : null}

        <AppText style={styles.section}>{t('Scene comfort preferences')}</AppText>
        <View style={styles.wrap}>
          {catalog.sceneComfortOptions.map((option) => (
            <SelectChip
              key={option.code}
              label={option.label}
              selected={comfort.includes(option.code)}
              onPress={() =>
                setComfort((s) =>
                  s.includes(option.code) ? s.filter((x) => x !== option.code) : [...s, option.code]
                )
              }
            />
          ))}
        </View>
        <AppText variant="caption">
          {t('Pick the scenes you are comfortable with. Leave all unselected if none apply.')}
        </AppText>
        <InlineError message={error} />
      </View>
      <PickerSheet
        visible={bodyOpen}
        title={t('Body type')}
        options={catalog.bodyTypes.map((b) => ({ value: b.code, label: b.label }))}
        value={bodyType ? [bodyType] : []}
        onChange={([v]) => {
          if (!v) return;
          setBodyType(v);
          form.touch('bodyType');
        }}
        onClose={() => setBodyOpen(false)}
      />
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  travel: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  section: { fontFamily: fonts.semibold, fontSize: 14.5, marginTop: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});

export default function CastingDetails() {
  const step = useTalentStep('casting');
  if (!step.profile.data || !step.catalog.data) return <LoadingState style={{ flex: 1 }} />;
  return <CastingForm profile={step.profile.data} catalog={step.catalog.data} />;
}
