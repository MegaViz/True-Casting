import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useBlocks, useCatalog, useMe, useNotificationPreferences } from '@/api/account';
import { useCompany, useCompanyVerification, useRepresentativeId } from '@/api/company';
import { CompanyTopBar } from '@/components/company/CompanyTopBar';
import {
  BadgeCheck,
  Bell,
  FileText,
  IdCard,
  MessageSquareWarning,
  User,
  UserX,
} from '@/components/icons';
import { ApprovalCard } from '@/components/system/ApprovalCard';
import { SignOutSheet } from '@/components/system/SignOutSheet';
import {
  AppText,
  Button,
  FadeInView,
  LoadingState,
  ScalePressable,
  Screen,
  ScrollBody,
  StatusBadge,
  useTabBarPadding,
} from '@/components/ui';
import { RepresentativeIdSheet } from '@/features/company/RepresentativeIdSheet';
import { HandleEditor } from '@/features/profiles/HandleEditor';
import { shareProfile } from '@/features/profiles/share';
import { SettingsGroup, SettingsRow } from '@/features/settings/SettingsList';
import { colors, fonts, gradients, radius } from '@/theme';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <AppText style={styles.factLabel}>{label}</AppText>
      <AppText style={styles.factValue} numberOfLines={1}>
        {value || '—'}
      </AppText>
    </View>
  );
}

/** Figma company profile: account card, verification, settings and logout. */
export default function CompanyProfile() {
  const { t } = useTranslation();
  const tabPad = useTabBarPadding();
  const owner = useMe().data?.companyRole !== 'MEMBER';
  const company = useCompany();
  const verification = useCompanyVerification();
  const repId = useRepresentativeId();
  const [repSheet, setRepSheet] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const catalog = useCatalog();
  const blocks = useBlocks();
  const prefs = useNotificationPreferences();
  const push = prefs.data?.items.some((p) => p.channel === 'PUSH' && p.enabled);
  const email = prefs.data?.items.some((p) => p.channel === 'EMAIL' && p.enabled);
  const c = company.data;
  if (!c) return <LoadingState style={{ flex: 1 }} />;

  const category = catalog.data?.categories.find((x) => x.code === c.categoryCode)?.label ?? '';
  const city = catalog.data?.cities.find((x) => x.id === c.cityId)?.label ?? '';
  const site = (c.website ?? '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const status = verification.data?.status ?? c.verificationStatus;
  const blocked = blocks.data?.items?.length ?? 0;

  return (
    <Screen>
      <CompanyTopBar />
      <ScrollBody contentContainerStyle={{ paddingTop: 12, paddingBottom: tabPad, gap: 18 }}>
        <FadeInView distance={8} style={styles.cardWrap}>
          <LinearGradient
            colors={gradients.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.card}>
            <View style={styles.ring} />
            <View style={styles.cardTop}>
              <AppText style={styles.cardEyebrow}>{t('COMPANY ACCOUNT')}</AppText>
              {owner ? (
                <ScalePressable
                  accessibilityRole="button"
                  scaleTo={0.94}
                  onPress={() => router.push('/onboarding/company/profile?edit=1')}
                  style={styles.edit}>
                  <AppText style={{ color: '#FFF', fontSize: 12, fontFamily: fonts.semibold }}>
                    {t('Edit profile')}
                  </AppText>
                </ScalePressable>
              ) : null}
            </View>
            {c.verified ? (
              <View style={styles.verified}>
                <BadgeCheck size={13} color={colors.spotlight} />
                <AppText style={{ color: '#FFF', fontSize: 12, fontFamily: fonts.semibold }}>
                  {t('Verified company')}
                </AppText>
              </View>
            ) : null}
            <AppText style={styles.name}>{c.companyName}</AppText>
            <AppText style={{ color: 'rgba(255,255,255,0.82)', fontSize: 13, marginTop: 4 }}>
              {[category, city].filter(Boolean).join(' · ')}
            </AppText>
            <View style={styles.facts}>
              <Fact label={t('CATEGORY')} value={category} />
              <Fact label={t('CITY')} value={city} />
              <Fact label={t('WEBSITE')} value={site} />
            </View>
          </LinearGradient>
        </FadeInView>

        <ApprovalCard kind="company" status={status} reason={verification.data?.latest?.reason} />

        {owner ? (
          <View>
            <HandleEditor
              kind="company"
              handle={c.handle}
              nextChangeAt={c.nextHandleChangeAt}
              suggestFrom={c.companyName}
            />
          </View>
        ) : (
          <View>
            <Button
              label={t('Share company profile')}
              variant="outline"
              size="sm"
              onPress={() => void shareProfile('company', c.handle)}
            />
          </View>
        )}

        {owner ? (
          <>
            <SettingsGroup title={t('Verification')} hint={t('Trust & safety')}>
              <SettingsRow
                first
                icon={FileText}
                title={t('Business proof')}
                subtitle={
                  status === 'VERIFIED'
                    ? t('Approved')
                    : status === 'UNDER_REVIEW'
                      ? t('Under review')
                      : status === 'REJECTED'
                        ? (verification.data?.latest?.reason ?? t('Rejected'))
                        : t('Not submitted')
                }
                right={<StatusBadge status={status} size="xs" />}
                onPress={
                  status === 'NOT_SUBMITTED' || status === 'REJECTED'
                    ? () => router.push('/onboarding/company/verification')
                    : undefined
                }
              />
              <SettingsRow
                icon={IdCard}
                title={t('Representative ID')}
                subtitle={
                  repId.data
                    ? repId.data.status === 'APPROVED'
                      ? t('Approved')
                      : repId.data.status === 'PENDING'
                        ? t('Under review')
                        : (repId.data.reason ?? t('Rejected'))
                    : t('Optional · Not submitted')
                }
                right={
                  repId.data ? <StatusBadge status={repId.data.status} size="xs" /> : undefined
                }
                onPress={
                  !repId.data || repId.data.status === 'REJECTED'
                    ? () => setRepSheet(true)
                    : undefined
                }
              />
            </SettingsGroup>
            <RepresentativeIdSheet visible={repSheet} onClose={() => setRepSheet(false)} />
          </>
        ) : null}

        <SettingsGroup title={t('Settings')} hint={t('Preferences')}>
          <SettingsRow
            first
            icon={User}
            title={t('Team')}
            onPress={() => router.push('/company/team' as Href)}
          />
          <SettingsRow
            icon={Bell}
            title={t('Notifications')}
            subtitle={
              prefs.data
                ? push && email
                  ? t('Push and email enabled')
                  : push
                    ? t('Push enabled')
                    : email
                      ? t('Email enabled')
                      : t('Off')
                : undefined
            }
            onPress={() => router.push('/settings/notifications')}
          />
          <SettingsRow
            icon={UserX}
            title={t('Blocked accounts')}
            subtitle={t('{{count}} accounts', { count: blocked })}
            onPress={() => router.push('/settings/blocked')}
          />
          <SettingsRow
            icon={MessageSquareWarning}
            title={t('Report a problem')}
            subtitle={t('Help and support')}
            onPress={() => router.push('/support' as Href)}
          />
        </SettingsGroup>

        <Button label={t('Logout')} variant="outline" onPress={() => setConfirmLogout(true)} />
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/settings/delete')}
          style={{ alignSelf: 'center' }}>
          <AppText style={{ color: colors.primary, fontSize: 13, fontFamily: fonts.medium }}>
            {t('Delete account')}
          </AppText>
        </Pressable>
      </ScrollBody>
      <SignOutSheet visible={confirmLogout} onClose={() => setConfirmLogout(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardWrap: { borderRadius: radius.xl },
  card: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: 18,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.25)',
  },
  ring: {
    position: 'absolute',
    right: -40,
    top: -50,
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 22,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardEyebrow: {
    color: '#FFF',
    fontFamily: fonts.bold,
    fontSize: 10.5,
    letterSpacing: 1.4,
    flexShrink: 1,
  },
  edit: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  verified: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(22,18,28,0.26)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 12,
  },
  name: { color: '#FFF', fontFamily: fonts.displayBold, fontSize: 24, marginTop: 10 },
  facts: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.25)',
  },
  factLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 10, letterSpacing: 1 },
  factValue: { color: '#FFF', fontSize: 12.5, marginTop: 3, fontFamily: fonts.medium },
});
