import { router } from 'expo-router';
import {
  Clapperboard,
  FileText,
  Link,
  Search,
  ShieldCheck,
  TvMinimalPlay,
  User,
} from '@/components/icons';
import { useTranslation } from 'react-i18next';

import { useCatalog } from '@/api/account';
import { useTalentMe } from '@/api/talent';
import { Header, Screen, ScrollBody } from '@/components/ui';
import { talentStepHref, tracksFor, type TalentStepId } from '@/features/onboarding/talentSteps';
import { SettingsGroup, SettingsRow } from '@/features/settings/SettingsList';

/** Edit entry points for every part of the talent profile. */
export default function EditProfiles() {
  const { t } = useTranslation();
  const me = useTalentMe();
  const catalog = useCatalog();
  const tracks = tracksFor(me.data?.categoryCodes ?? [], catalog.data);
  const go = (step: TalentStepId) => router.push(talentStepHref(step, true));

  return (
    <Screen>
      <Header title={t('Edit profile')} />
      <ScrollBody contentContainerStyle={{ paddingTop: 10, gap: 24 }}>
        <SettingsGroup title={t('PROFILE')}>
          <SettingsRow
            first
            icon={User}
            title={t('Basic details')}
            subtitle={t('Name, photo, city and languages')}
            onPress={() => go('basic')}
          />
          <SettingsRow
            icon={TvMinimalPlay}
            title={t('What you do')}
            subtitle={t('Creator and casting roles')}
            onPress={() => go('roles')}
          />
          <SettingsRow
            icon={Search}
            title={t('What you are open to')}
            subtitle={t('Shown as badges on your profile')}
            onPress={() => go('open-to')}
          />
        </SettingsGroup>
        <SettingsGroup title={t('PORTFOLIO')}>
          {tracks.creator ? (
            <SettingsRow
              first
              icon={Link}
              title={t('Creator details')}
              subtitle={t('Social stats, niche and sample reels')}
              onPress={() => go('creator')}
            />
          ) : null}
          {tracks.casting ? (
            <SettingsRow
              first={!tracks.creator}
              icon={Clapperboard}
              title={t('Casting details')}
              subtitle={t('Appearance, photos and showreel')}
              onPress={() => go('casting')}
            />
          ) : null}
          <SettingsRow
            first={!tracks.creator && !tracks.casting}
            icon={FileText}
            title={t('My rates')}
            subtitle={t('Rate card and day rate')}
            onPress={() => go('rates')}
          />
          <SettingsRow
            icon={ShieldCheck}
            title={t('ID verification')}
            subtitle={t('Aadhaar or PAN')}
            onPress={() => go('kyc')}
          />
        </SettingsGroup>
      </ScrollBody>
    </Screen>
  );
}
