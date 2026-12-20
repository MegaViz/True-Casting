import { number } from '@truecasting/validation';
import { router, useLocalSearchParams } from 'expo-router';
import { FileText } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { catalogLookups } from '@/api/account';
import { errorMessage } from '@/api/errors';
import { useRateSuggestions, useSaveCreator, useSaveRates } from '@/api/talent';
import type { Catalog, DeliverableKind, OwnTalentProfile } from '@/api/types';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { AppText, InlineError, LoadingState, NoteBox, TextField } from '@/components/ui';
import { LinksEditor } from '@/features/talent/ProfileLinks';
import { tracksFor, useTalentStep } from '@/features/onboarding/talentSteps';
import { paiseToInput, rupeeRangeFull, toPaise } from '@/lib/format';
import { mergeRateCard, RATE_CARD_FORM, rateCardToForm } from '@/lib/rateCard';
import { useFieldErrors } from '@/lib/useFieldErrors';
import { toast } from '@/state/toast';
import { colors, fonts } from '@/theme';

const PLACEHOLDERS: Partial<Record<DeliverableKind, string>> = {
  IG_REEL: '₹18,000',
  IG_STORY: '₹6,000',
  YT_VIDEO: '₹25,000',
  FB_REEL: '₹10,000',
};

/** Figma frames 10 / 17: my rates. */
function RatesForm({ profile, catalog }: { profile: OwnTalentProfile; catalog: Catalog }) {
  const { t } = useTranslation();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === '1';
  const step = useTalentStep('rates');
  const suggestions = useRateSuggestions();
  const saveCreator = useSaveCreator();
  const saveRates = useSaveRates();
  const [card, setCard] = useState<Partial<Record<DeliverableKind, string>>>(() =>
    Object.fromEntries(
      Object.entries(rateCardToForm(profile.creator?.rateCard ?? [])).map(([kind, paise]) => [
        kind,
        paiseToInput(paise),
      ])
    )
  );
  const [dayRate, setDayRate] = useState(
    paiseToInput(profile.dayRatePaise ?? profile.casting?.dayRatePaise)
  );
  const [error, setError] = useState<string | null>(null);

  const tracks = tracksFor(profile.categoryCodes, catalog);

  const lookups = catalogLookups(catalog);
  const rawDayRate = dayRate.replace(/[^\d]/g, '');
  const form = useFieldErrors(
    {
      dayRate: {
        label: 'Day rate',
        required: tracks.casting,
        rules: [number('Day rate', { min: 1, integer: true })],
      },
    },
    { dayRate: rawDayRate }
  );

  const submit = async () => {
    setError(null);
    if (!form.validate()) return;
    const rateCard = mergeRateCard(
      profile.creator?.rateCard ?? [],
      Object.fromEntries(RATE_CARD_FORM.map(({ kind }) => [kind, toPaise(card[kind] ?? '')]))
    );
    const day = toPaise(dayRate);
    if (tracks.creator && rateCard.length === 0)
      return setError(t('Add a price for at least one type of content.'));
    try {
      if (tracks.creator) {
        // Keep the rest of the creator tab as it is (PUT replaces the whole tab).
        await saveCreator.mutateAsync({
          nicheCodes: profile.creator?.nicheCodes ?? [],
          rateCard,
          audienceNotes: profile.creator?.audienceNotes ?? null,
          sampleReelUrls: profile.creator?.sampleReelUrls ?? [],
          sampleReelTitles: profile.creator?.sampleReelTitles ?? [],
        });
      }
      await saveRates.mutateAsync({
        minRatePaise: rateCard.length ? Math.min(...rateCard.map((r) => r.pricePaise)) : null,
        dayRatePaise: day,
      });
      if (editing) {
        toast.success(t('Rates saved'));
        router.back();
      } else step.next();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const ranges = suggestions.data?.suggestions ?? [];

  return (
    <OnboardingLayout
      stepIndex={step.index}
      stepCount={step.count}
      number={step.number}
      icon={FileText}
      title={t('My rates')}
      subtitle={t('Set clear expectations. You can always negotiate.')}
      allowSignOut={!editing}
      ctaLabel={editing ? t('Save changes') : t('Continue')}
      ctaLoading={saveCreator.isPending || saveRates.isPending}
      onContinue={() => void submit()}>
      <View style={{ gap: 16 }}>
        <NoteBox>
          <AppText
            style={{ color: '#5B4A50', fontSize: 15, lineHeight: 22, fontFamily: fonts.semibold }}>
            {t('Suggested rates')}
          </AppText>
          <AppText style={{ color: '#5B4A50', fontSize: 14, lineHeight: 21, marginTop: 2 }}>
            {t('Based on your followers and engagement. You set the final rate.')}
          </AppText>
          {ranges.map((range) => (
            <AppText
              key={range.categoryCode}
              style={{ color: colors.primaryDeep, fontSize: 14, marginTop: 6 }}>
              {lookups.category(range.categoryCode)}:{' '}
              {rupeeRangeFull(range.minPaise, range.maxPaise)}
            </AppText>
          ))}
        </NoteBox>
        {tracks.creator ? (
          <>
            <AppText style={{ fontFamily: fonts.displaySemi, fontSize: 17.5, color: colors.ink }}>
              {t('Creator rate card')}
            </AppText>
            {RATE_CARD_FORM.map(({ kind, label }) => (
              <TextField
                key={kind}
                label={t(label)}
                value={card[kind] ? `₹${card[kind]}` : ''}
                onChangeText={(v) => {
                  const paise = toPaise(v);
                  setCard((c) => ({ ...c, [kind]: paise ? paiseToInput(paise) : '' }));
                  setError(null);
                }}
                placeholder={PLACEHOLDERS[kind]}
                keyboardType="number-pad"
              />
            ))}
          </>
        ) : null}
        {tracks.casting || tracks.creator ? (
          <>
            <AppText
              style={{
                fontFamily: fonts.displaySemi,
                fontSize: 17.5,
                color: colors.ink,
                marginTop: 4,
              }}>
              {tracks.casting ? t('Casting') : t('Shoot day')}
            </AppText>
            <TextField
              label={tracks.casting ? t('Day rate / project expectation') : t('Shoot day')}
              required={tracks.casting}
              {...form.field('dayRate')}
              value={dayRate ? `₹${dayRate}` : ''}
              onChangeText={(v) => {
                const paise = toPaise(v);
                setDayRate(paise ? paiseToInput(paise) : '');
                setError(null);
              }}
              placeholder={t('₹15,000 per day')}
              keyboardType="number-pad"
              right={dayRate ? <AppText variant="small">{t('per day')}</AppText> : undefined}
            />
          </>
        ) : null}
        {tracks.creator && !editing ? <LinksEditor kind="PORTFOLIO" links={profile.links} /> : null}
        <InlineError message={error} />
      </View>
    </OnboardingLayout>
  );
}

export default function Rates() {
  const step = useTalentStep('rates');
  if (!step.profile.data || !step.catalog.data) return <LoadingState style={{ flex: 1 }} />;
  return <RatesForm profile={step.profile.data} catalog={step.catalog.data} />;
}
