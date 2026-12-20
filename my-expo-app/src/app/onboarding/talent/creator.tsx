import { router, useLocalSearchParams } from 'expo-router';
import { Link, Pencil, Plus } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { errorMessage, isApiError } from '@/api/errors';
import { useSaveCreator } from '@/api/talent';
import type { Catalog, OwnTalentProfile, SocialPlatform } from '@/api/types';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import {
  AppText,
  Card,
  InitialAvatar,
  InlineError,
  LoadingState,
  PickerSheet,
  SelectField,
  Tag,
  TextField,
} from '@/components/ui';
import { PLATFORM_LABEL, SocialSheet } from '@/features/onboarding/SocialSheet';
import { useTalentStep } from '@/features/onboarding/talentSteps';
import { compactCount } from '@/lib/format';
import { isSocialPostUrl } from '@/lib/socialLinks';
import { useFieldErrors } from '@/lib/useFieldErrors';
import { length, type Rule } from '@truecasting/validation';
import { toast } from '@/state/toast';
import { colors, fonts } from '@/theme';

const PLATFORMS: SocialPlatform[] = ['INSTAGRAM', 'YOUTUBE', 'FACEBOOK'];

/** Figma frame 9: creator details. */
function CreatorForm({ profile, catalog }: { profile: OwnTalentProfile; catalog: Catalog }) {
  const { t } = useTranslation();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === '1';
  const step = useTalentStep('creator');
  const save = useSaveCreator();
  const [sheet, setSheet] = useState<SocialPlatform | null>(null);
  const [nichePicker, setNichePicker] = useState(false);
  const [niche, setNiche] = useState<string>(profile.creator?.nicheCodes[0] ?? '');
  const [reel1, setReel1] = useState(profile.creator?.sampleReelUrls[0] ?? '');
  const [reel2, setReel2] = useState(profile.creator?.sampleReelUrls[1] ?? '');
  const [title1, setTitle1] = useState(profile.creator?.sampleReelTitles[0] ?? '');
  const [title2, setTitle2] = useState(profile.creator?.sampleReelTitles[1] ?? '');
  const [audience, setAudience] = useState(profile.creator?.audienceNotes ?? '');
  const [error, setError] = useState<string | null>(null);

  const uploadedReels = profile.media.sampleReels.filter((r) => r.media).length;
  const rows = [
    { url: reel1.trim(), title: title1.trim() },
    { url: reel2.trim(), title: title2.trim() },
  ].filter((row) => row.url);
  const reels = rows.map((row) => row.url);
  const reelLink: Rule = (v) =>
    isSocialPostUrl(v)
      ? undefined
      : 'Use an Instagram, YouTube or Facebook link that starts with https://';
  const form = useFieldErrors(
    {
      niche: { label: 'Primary niche', required: true },
      audience: { label: 'Audience location', rules: [length('Audience location', { max: 500 })] },
      reel1: { label: 'Sample reel 1', rules: [reelLink] },
      reel2: { label: 'Sample reel 2', rules: [reelLink] },
      title1: { label: 'Title', rules: [length('Title', { max: 40 })] },
      title2: { label: 'Title', rules: [length('Title', { max: 40 })] },
    },
    { niche, audience, reel1, reel2, title1, title2 }
  );

  const submit = () => {
    setError(null);
    if (!form.validate()) return;
    if (profile.social.length === 0)
      return setError(t('Add at least one social account above, then continue.'));
    if (reels.length + uploadedReels < 2)
      return setError(t('Add links to two sample reels or videos.'));
    save.mutate(
      {
        nicheCodes: [niche],
        rateCard: profile.creator?.rateCard ?? [],
        audienceNotes: audience.trim() || null,
        sampleReelUrls: reels,
        sampleReelTitles: rows.map((row) => row.title),
      },
      {
        onSuccess: () => {
          if (editing) {
            toast.success(t('Creator profile saved'));
            router.back();
          } else step.next();
        },
        onError: (e) => {
          if (!(isApiError(e) && form.setServerErrors(e.fieldErrors))) setError(errorMessage(e));
        },
      }
    );
  };

  const nicheLabel = catalog.niches.find((n) => n.code === niche)?.label ?? niche;

  return (
    <OnboardingLayout
      stepIndex={step.index}
      stepCount={step.count}
      number={step.number}
      icon={Link}
      title={t('Creator details')}
      subtitle={t('Connect your channels and show brands your work.')}
      allowSignOut={!editing}
      ctaLabel={editing ? t('Save changes') : t('Continue')}
      ctaLoading={save.isPending}
      onContinue={submit}>
      <View style={{ gap: 16 }}>
        {PLATFORMS.map((platform) => {
          const account = profile.social.find((s) => s.platform === platform);
          const name = PLATFORM_LABEL[platform];
          return (
            <Card key={platform} style={styles.channel} onPress={() => setSheet(platform)}>
              <InitialAvatar initial={name[0] ?? '?'} size={42} />
              <View style={{ flex: 1 }}>
                <AppText style={{ fontSize: 16, fontFamily: fonts.semibold }}>{name}</AppText>
                <AppText style={styles.stats}>
                  {account
                    ? [
                        t('{{count}} {{unit}}', {
                          count: compactCount(account.followers),
                          unit: platform === 'YOUTUBE' ? t('subscribers') : t('followers'),
                        }),
                        account.engagementRate != null
                          ? t('{{rate}}% engagement', { rate: account.engagementRate })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : t('Add your stats')}
                </AppText>
              </View>
              {account ? (
                <View style={{ alignItems: 'flex-end', gap: 8 }}>
                  <Tag
                    label={account.badge === 'verified' ? t('Verified stats') : t('Self-reported')}
                  />
                  <Pencil size={16} color={colors.textMuted} />
                </View>
              ) : (
                <Plus
                  size={24}
                  color={colors.text}
                  accessibilityLabel={t('Add {{name}}', { name })}
                />
              )}
            </Card>
          );
        })}
        <SelectField
          label={t('Primary niche')}
          required
          error={form.errors.niche}
          value={nicheLabel}
          placeholder={t('Select your niche')}
          strongValue
          showChevron
          onPress={() => setNichePicker(true)}
        />
        <TextField
          label={t('Audience location')}
          {...form.field('audience')}
          value={audience}
          onChangeText={setAudience}
          placeholder="India · 82%"
          maxLength={500}
        />
        <TextField
          label={t('Sample reel or video 1')}
          {...form.field('reel1')}
          value={reel1}
          onChangeText={(v) => {
            setReel1(v);
            setError(null);
          }}
          placeholder="https://instagram.com/reel/..."
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <TextField
          label={t('Title for reel 1 (optional)')}
          {...form.field('title1')}
          value={title1}
          onChangeText={setTitle1}
          maxLength={40}
        />
        <TextField
          label={t('Sample reel or video 2')}
          {...form.field('reel2')}
          value={reel2}
          onChangeText={(v) => {
            setReel2(v);
            setError(null);
          }}
          placeholder="https://youtube.com/watch/..."
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <TextField
          label={t('Title for reel 2 (optional)')}
          {...form.field('title2')}
          value={title2}
          onChangeText={setTitle2}
          maxLength={40}
        />
        <InlineError message={error} />
      </View>

      <SocialSheet
        platform={sheet}
        current={profile.social.find((s) => s.platform === sheet)}
        canConnect={sheet !== null && profile.socialConnect.includes(sheet)}
        onClose={() => setSheet(null)}
      />
      <PickerSheet
        visible={nichePicker}
        title={t('Primary niche')}
        options={catalog.niches.map((n) => ({ value: n.code, label: n.label }))}
        value={niche ? [niche] : []}
        onChange={([v]) => {
          if (!v) return;
          setNiche(v);
          setError(null);
          form.touch('niche');
        }}
        onClose={() => setNichePicker(false)}
      />
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  channel: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  stats: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 19, marginTop: 2 },
});

export default function CreatorDetails() {
  const step = useTalentStep('creator');
  if (!step.profile.data || !step.catalog.data) return <LoadingState style={{ flex: 1 }} />;
  return <CreatorForm profile={step.profile.data} catalog={step.catalog.data} />;
}
