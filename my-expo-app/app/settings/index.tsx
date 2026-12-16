import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import {
  catalogLookups,
  useBlocks,
  useCatalog,
  useMe,
  useNotificationPreferences,
  useSaveNotificationPreferences,
  useUpdateMe,
} from '@/api/account';
import { useCompany } from '@/api/company';
import { useSaveAvailability, useTalentMe } from '@/api/talent';
import { useSession } from '@/auth/session';
import {
  Bell,
  Building2,
  Check,
  CircleHelp,
  Eye,
  Globe,
  Lock,
  LogOut,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Star,
  TvMinimalPlay,
  User,
  UserX,
  Wallet,
} from '@/components/icons';
import { SignOutSheet } from '@/components/system/SignOutSheet';
import {
  AnimatedProgressBar,
  AppText,
  BottomSheet,
  Button,
  FadeInView,
  Header,
  PickerSheet,
  RemoteAvatar,
  ScalePressable,
  Screen,
  ScrollBody,
  StatusBadge,
  Tag,
  Toggle,
} from '@/components/ui';
import { env } from '@/config/env';
import { tracksFor } from '@/features/onboarding/talentSteps';
import { SettingsGroup, SettingsRow } from '@/features/settings/SettingsList';
import { useLanguageSwitch } from '@/features/settings/useLanguage';
import { nextProfileStep } from '@/features/talent/strength';
import { LANGUAGES } from '@/i18n';
import { openWebPage, supportEmail } from '@/lib/links';
import { colors, fonts, gradients, radius } from '@/theme';

/** Figma frame 32: settings (role-aware). */
export default function Settings() {
  const { t } = useTranslation();
  const user = useSession((s) => s.user);
  const company = user?.accountType === 'COMPANY';
  const me = useMe();
  const owner = me.data?.companyRole !== 'MEMBER';
  const updateMe = useUpdateMe();
  const talent = useTalentMe(!company);
  const companyProfile = useCompany(company);
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const blocks = useBlocks();
  const prefs = useNotificationPreferences();
  const savePrefs = useSaveNotificationPreferences();
  const language = useLanguageSwitch();
  const [sheet, setSheet] = useState<null | 'language' | 'help' | 'logout'>(null);

  const matches = (prefs.data?.items ?? []).filter((p) => p.category === 'MATCHES');
  const alertsOn = matches.some((p) => p.enabled);
  const toggleAlerts = (on: boolean) => {
    const before = prefs.data?.items ?? [];
    const next = before.map((p) =>
      p.category === 'MATCHES' && (p.channel !== 'WHATSAPP' || user?.phone)
        ? { ...p, enabled: on }
        : p
    );
    savePrefs.mutate(next);
  };
  const availability = useSaveAvailability();

  const profile = talent.data;
  const comp = companyProfile.data;
  const name = company
    ? (comp?.companyName ?? '')
    : profile?.stageName || profile?.displayName || user?.name || '';
  const headline = company
    ? [comp?.representativeName, lookups.city(comp?.cityId)].filter(Boolean).join(' · ')
    : [
        (profile?.categoryCodes ?? []).map(lookups.category).slice(0, 2).join(' + '),
        lookups.city(profile?.cityId),
      ]
        .filter(Boolean)
        .join(' · ');
  const tracks = tracksFor(profile?.categoryCodes ?? [], catalog.data);
  const profileCount = Number(tracks.creator) + Number(tracks.casting);
  const hint = profile ? nextProfileStep(profile, tracks) : null;
  const strength = profile?.completeness ?? 0;
  const verified = company ? Boolean(comp?.verified) : Boolean(profile?.kycVerified);

  return (
    <Screen>
      <Header title={t('Settings')} />
      <ScrollBody contentContainerStyle={{ paddingTop: 8, gap: 18 }}>
        <FadeInView distance={8} style={styles.accountWrap}>
          <LinearGradient
            colors={gradients.velvetCrimson}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.account}>
            <View style={styles.accountGlow} pointerEvents="none" />
            <View style={{ flexDirection: 'row', gap: 13, alignItems: 'center' }}>
              <View>
                <RemoteAvatar
                  media={company ? comp?.logo : profile?.profilePhoto}
                  name={name || '?'}
                  size={56}
                  rounded={18}
                  style={{ borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)' }}
                />
                {verified ? (
                  <View style={styles.verifiedDot}>
                    <Check size={10} color="#FFF" strokeWidth={3} />
                  </View>
                ) : null}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText style={styles.eyebrow}>{t('YOUR ACCOUNT')}</AppText>
                <AppText style={styles.name} numberOfLines={1}>
                  {name}
                </AppText>
                {headline ? (
                  <AppText style={{ color: '#C9C4D0', fontSize: 12.5, lineHeight: 17 }}>
                    {headline}
                  </AppText>
                ) : null}
              </View>
              <ScalePressable
                style={styles.edit}
                scaleTo={0.94}
                accessibilityRole="button"
                onPress={() =>
                  router.push(
                    company
                      ? '/onboarding/company/profile?edit=1'
                      : '/onboarding/talent/basic?edit=1'
                  )
                }>
                <AppText style={{ color: '#FFF', fontFamily: fonts.semibold, fontSize: 12.5 }}>
                  {t('Edit')}
                </AppText>
              </ScalePressable>
            </View>
            {!company ? (
              <View style={styles.strength}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <AppText style={{ color: '#F7F3EF', fontFamily: fonts.medium, fontSize: 13 }}>
                    {t('Profile strength')}
                  </AppText>
                  <AppText
                    style={{ color: '#FF6A87', fontFamily: fonts.displayBold, fontSize: 16.5 }}>
                    {strength}%
                  </AppText>
                </View>
                <AppText
                  style={{
                    color: colors.textOnDarkMuted,
                    fontSize: 12,
                    marginTop: 2,
                    marginBottom: 10,
                  }}>
                  {hint ? t('Next: {{step}}', { step: hint }) : t('Looking great.')}
                </AppText>
                <AnimatedProgressBar
                  progress={strength / 100}
                  height={5}
                  trackColor="rgba(255,255,255,0.12)"
                  fillColor="#ED4364"
                />
              </View>
            ) : null}
          </LinearGradient>
        </FadeInView>

        <SettingsGroup title={t('ACCOUNT & PROFILE')} hint={t('Keep your public details polished')}>
          {company ? (
            <>
              {owner ? (
                <>
                  <SettingsRow
                    first
                    icon={Building2}
                    title={t('Company profile')}
                    subtitle={t('Name, representative, work email and logo')}
                    onPress={() => router.push('/onboarding/company/profile?edit=1')}
                  />
                  <SettingsRow
                    icon={Wallet}
                    title={t('Wallet and invoices')}
                    subtitle={t('Credits, history and GST invoices')}
                    onPress={() => router.push('/company/wallet')}
                  />
                </>
              ) : null}
              <SettingsRow
                first={!owner}
                icon={Star}
                title={t('Shortlists')}
                subtitle={t('Saved talent for your projects')}
                onPress={() => router.push('/company/shortlists')}
              />
            </>
          ) : (
            <>
              <SettingsRow
                first
                icon={User}
                title={t('Personal details')}
                subtitle={t('Name, location and languages')}
                onPress={() => router.push('/onboarding/talent/basic?edit=1')}
              />
              <SettingsRow
                icon={TvMinimalPlay}
                title={t('Creator & casting profiles')}
                subtitle={t('Portfolio, rates and appearance')}
                right={
                  profileCount ? (
                    <Tag label={profileCount === 2 ? t('2 profiles') : t('1 profile')} size="xs" />
                  ) : undefined
                }
                onPress={() => router.push('/settings/profiles')}
              />
            </>
          )}
        </SettingsGroup>

        <SettingsGroup title={t('PREFERENCES')} hint={t('Make True Casting work your way')}>
          {!company ? (
            <SettingsRow
              first
              icon={Bell}
              title={t('New opportunity alerts')}
              subtitle={t('Matching collabs and casting calls')}
              right={
                <Toggle
                  value={alertsOn}
                  disabled={savePrefs.isPending || !prefs.data}
                  label={t('New opportunity alerts')}
                  onChange={toggleAlerts}
                />
              }
            />
          ) : null}
          {!company && profile ? (
            <SettingsRow
              icon={Sparkles}
              title={t('Open to opportunities')}
              subtitle={t('Appear higher in relevant searches')}
              right={
                <Toggle
                  value={profile.openToOpportunities}
                  onChange={(openToOpportunities) => availability.mutate({ openToOpportunities })}
                />
              }
            />
          ) : null}
          {!company && me.data ? (
            <SettingsRow
              icon={Eye}
              title={t('Read receipts and online status')}
              subtitle={t('Let companies see when you have read their messages')}
              right={
                <Toggle
                  value={me.data.chatActivityVisible ?? false}
                  disabled={updateMe.isPending}
                  label={t('Read receipts and online status')}
                  onChange={(chatActivityVisible) => updateMe.mutate({ chatActivityVisible })}
                />
              }
            />
          ) : null}
          {me.data?.featureFlags?.e2eeChat ? (
            <SettingsRow
              icon={Lock}
              title={t('Encrypted chat backup')}
              subtitle={t('Read your encrypted messages on a new device')}
              onPress={() => router.push('/settings/chat-backup')}
            />
          ) : null}
          <SettingsRow
            first={company}
            icon={Bell}
            title={t('Notification preferences')}
            subtitle={t('Choose what we tell you about')}
            onPress={() => router.push('/settings/notifications')}
          />
          <SettingsRow
            icon={Globe}
            title={t('Language')}
            subtitle={LANGUAGES.map((l) => l.native).join(' · ')}
            right={
              <AppText style={{ color: colors.textSecondary, fontFamily: fonts.medium }}>
                {LANGUAGES.find((l) => l.code === language.current)?.native}
              </AppText>
            }
            onPress={() => setSheet('language')}
          />
          <SettingsRow
            icon={ShieldCheck}
            title={t('Sign-in and security')}
            subtitle={t('Two-factor authentication and your email')}
            onPress={() => router.push('/settings/security')}
          />
          <SettingsRow
            icon={Lock}
            title={t('Privacy controls')}
            subtitle={t('Contact sharing, devices and your data')}
            onPress={() => router.push('/settings/privacy')}
          />
        </SettingsGroup>

        <SettingsGroup title={t('TRUST & SUPPORT')} hint={t('Your safety comes first')}>
          <SettingsRow
            first
            icon={ShieldCheck}
            title={company ? t('Business verification') : t('Identity verification')}
            subtitle={
              verified
                ? company
                  ? t('Your company is verified')
                  : t('Your ID is verified')
                : t('Required before paid selection')
            }
            right={
              <StatusBadge
                status={
                  company
                    ? (comp?.verificationStatus ?? 'NOT_SUBMITTED')
                    : (profile?.kycStatus ?? 'NOT_SUBMITTED')
                }
                size="xs"
              />
            }
            onPress={() =>
              router.push(
                company ? '/onboarding/company/verification' : '/onboarding/talent/kyc?edit=1'
              )
            }
          />
          <SettingsRow
            icon={UserX}
            title={t('Blocked accounts')}
            subtitle={t('{{count}} accounts', { count: blocks.data?.items.length ?? 0 })}
            onPress={() => router.push('/settings/blocked')}
          />
          <SettingsRow
            icon={CircleHelp}
            title={t('Help centre')}
            subtitle={t('Get support or report a problem')}
            onPress={() => setSheet('help')}
          />
        </SettingsGroup>

        <View style={{ gap: 18, alignItems: 'center', paddingBottom: 20 }}>
          <Button
            label={t('Log out')}
            variant="outline"
            icon={<LogOut size={20} color={colors.text} />}
            onPress={() => setSheet('logout')}
          />
          <Pressable
            onPress={() => router.push('/settings/delete')}
            hitSlop={8}
            accessibilityRole="button">
            <AppText style={{ color: colors.primary, fontFamily: fonts.semibold, fontSize: 15 }}>
              {t('Delete account')}
            </AppText>
          </Pressable>
          <AppText style={{ color: colors.textMuted, fontSize: 12 }}>
            {company ? t('True Casting for companies') : t('True Casting for talent')} ·{' '}
            {t('Version {{v}}', { v: env.appVersion })}
          </AppText>
        </View>
      </ScrollBody>

      <PickerSheet
        visible={sheet === 'language'}
        eyebrow={t('Preferences')}
        title={t('App language')}
        options={LANGUAGES.map((l) => ({ value: l.code, label: l.native }))}
        value={[language.current]}
        onChange={([v]) => v && language.change(v)}
        onClose={() => setSheet(null)}
      />
      <BottomSheet
        visible={sheet === 'help'}
        onClose={() => setSheet(null)}
        eyebrow={t('Trust & support')}
        title={t('Help centre')}>
        <View style={styles.group}>
          {(
            [
              ['faq', t('Frequently asked questions')],
              ['safety', t('Staying safe on True Casting')],
              ['community-guidelines', t('Community guidelines')],
              ['terms', t('Terms & Conditions')],
              ['privacy', t('Privacy Policy')],
            ] as const
          ).map(([page, label], i) => (
            <SettingsRow
              key={page}
              first={i === 0}
              icon={CircleHelp}
              title={label}
              onPress={() => void openWebPage(page)}
            />
          ))}
          <SettingsRow
            icon={MessageCircle}
            title={t('Chat with support')}
            subtitle={t('Write to the True Casting team')}
            onPress={() => {
              setSheet(null);
              router.push('/support' as Href);
            }}
          />
          <SettingsRow
            icon={CircleHelp}
            title={t('Contact support')}
            subtitle={supportEmail()}
            onPress={() => void Linking.openURL(`mailto:${supportEmail()}`)}
          />
        </View>
      </BottomSheet>
      <SignOutSheet visible={sheet === 'logout'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  accountWrap: { borderRadius: 22 },
  account: {
    borderRadius: 22,
    padding: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  accountGlow: {
    position: 'absolute',
    right: -40,
    top: -40,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(215,38,61,0.14)',
  },
  verifiedDot: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: '#16121C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { color: '#B5B0BE', fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1.4 },
  name: { color: '#F7F3EF', fontFamily: fonts.displayBold, fontSize: 21, letterSpacing: -0.35 },
  edit: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'flex-start',
  },
  strength: {
    marginTop: 16,
    padding: 13,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  group: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: 8,
  },
});
