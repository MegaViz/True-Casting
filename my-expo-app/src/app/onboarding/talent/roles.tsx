import { TvMinimalPlay } from '@/components/icons';
import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSaveCategories } from '@/api/talent';
import { CastingArt, InfluencerArt, RoleCard } from '@/components/onboarding/RoleCard';
import { OnboardingLayout } from '@/components/onboarding/OnboardingLayout';
import { AppText, LoadingState, SelectChip } from '@/components/ui';
import type { Catalog, OwnTalentProfile } from '@/api/types';
import { useTalentStep } from '@/features/onboarding/talentSteps';
import { colors, radius } from '@/theme';

const INFLUENCER = 'INFLUENCER';

/** Figma frames 6, 7, 13, 14: "What do you do?" → talent categories. */
function RolesForm({ profile, catalog }: { profile: OwnTalentProfile; catalog: Catalog }) {
  const { t } = useTranslation();
  const editing = useLocalSearchParams<{ edit?: string }>().edit === '1';
  const step = useTalentStep('roles');
  const save = useSaveCategories();
  const [influencer, setInfluencer] = useState(profile.categoryCodes.includes(INFLUENCER));
  const [casting, setCasting] = useState(profile.categoryCodes.some((c) => c !== INFLUENCER));
  const [castingRoles, setCastingRoles] = useState<string[]>(
    profile.categoryCodes.filter((c) => c !== INFLUENCER)
  );

  const castingOptions = useMemo(
    () =>
      (catalog?.categories ?? []).filter(
        (c) =>
          c.kind === 'TALENT' &&
          c.code !== INFLUENCER &&
          (c.track === 'CASTING' || c.track === 'BOTH')
      ),
    [catalog]
  );

  const codes = [...(influencer ? [INFLUENCER] : []), ...(casting ? castingRoles : [])];
  const disabled = codes.length === 0 || (casting && castingRoles.length === 0);

  const toggleRole = (code: string) =>
    setCastingRoles((current) =>
      current.includes(code)
        ? current.filter((c) => c !== code)
        : current.length >= 5
          ? current
          : [...current, code]
    );

  return (
    <OnboardingLayout
      stepIndex={step.index}
      stepCount={step.count}
      number={step.number}
      icon={TvMinimalPlay}
      title={t('What do you do?')}
      subtitle={t('Choose every role that describes your work.')}
      allowSignOut={!editing}
      ctaDisabled={disabled}
      ctaLabel={editing ? t('Save changes') : undefined}
      ctaLoading={save.isPending}
      onContinue={() =>
        save.mutate(
          { categoryCodes: codes },
          { onSuccess: () => (editing ? router.back() : step.next(codes)) }
        )
      }>
      <View style={{ gap: 16 }}>
        <RoleCard
          eyebrow={t('Create & collaborate')}
          title={t('Influencer')}
          body={t('Brand campaigns, social content and creator partnerships')}
          art={<InfluencerArt />}
          selected={influencer}
          onPress={() => setInfluencer((v) => !v)}
        />
        <RoleCard
          eyebrow={t('Perform & make')}
          title={t('Casting Talent')}
          body={t('Actors, models, performers and production crew')}
          art={<CastingArt />}
          selected={casting}
          onPress={() => setCasting((v) => !v)}
        />
        {casting ? (
          <View style={styles.panel}>
            <View style={styles.panelHead}>
              <AppText style={{ fontSize: 16 }}>{t('Select your casting roles')}</AppText>
              <AppText variant="caption" style={{ color: colors.textSecondary }}>
                {t('{{count}} selected', { count: castingRoles.length })}
              </AppText>
            </View>
            <View style={styles.wrap}>
              {castingOptions.map((option) => (
                <SelectChip
                  key={option.code}
                  size="sm"
                  label={option.label}
                  selected={castingRoles.includes(option.code)}
                  onPress={() => toggleRole(option.code)}
                />
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.beigeSoft, borderRadius: radius.xxl, padding: 20 },
  panelHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});

export default function Roles() {
  const step = useTalentStep('roles');
  if (!step.profile.data || !step.catalog.data) return <LoadingState style={{ flex: 1 }} />;
  return <RolesForm profile={step.profile.data} catalog={step.catalog.data} />;
}
