import { router } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { catalogLookups, useCatalog } from '@/api/account';
import { useTalentMe } from '@/api/talent';
import { EyeOff, Settings } from '@/components/icons';
import { ApprovalCard } from '@/components/common/ApprovalCard';
import {
  AnimatedProgressBar,
  AppText,
  Button,
  Card,
  Header,
  IconButton,
  NoteBox,
  QueryView,
  Screen,
  ScrollBody,
  useTabBarPadding,
} from '@/components/ui';
import { TalentProfileView } from '@/components/common/TalentProfileView';
import { colors, fonts } from '@/theme';

/** Figma frames 30–31: My Profile (as companies see it). */
export default function Profile() {
  const { t } = useTranslation();
  const tabPad = useTabBarPadding();
  const me = useTalentMe();
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);

  return (
    <Screen>
      <Header
        title={t('My Profile')}
        back={false}
        right={
          <IconButton
            label={t('Settings')}
            onPress={() => router.push('/settings')}
            style={styles.settingsBtn}>
            <Settings size={20} color={colors.text} strokeWidth={1.8} />
          </IconButton>
        }
      />
      <QueryView query={me}>
        {(profile) => (
          <ScrollBody
            contentContainerStyle={{ paddingBottom: tabPad, paddingTop: 8 }}
            refreshControl={
              <RefreshControl
                refreshing={me.isRefetching}
                onRefresh={() => void me.refetch()}
                tintColor={colors.primary}
              />
            }>
            <View style={{ marginBottom: 18 }}>
              <ApprovalCard kind="talent" status={profile.kycStatus} />
            </View>
            {profile.visibility !== 'VISIBLE' ? (
              <NoteBox style={{ marginBottom: 18, flexDirection: 'row', gap: 12 }}>
                <EyeOff size={20} color={colors.primaryDeep} />
                <AppText style={{ flex: 1, color: '#5B4A50', lineHeight: 21 }}>
                  {profile.visibility === 'HIDDEN_PENDING_CONSENT'
                    ? t('Your profile is hidden until guardian ID and consent are approved.')
                    : t('Your profile is hidden from companies.')}
                </AppText>
              </NoteBox>
            ) : null}
            <TalentProfileView
              profile={profile}
              catalog={catalog.data}
              lookups={lookups}
              owner
              footer={
                <Card style={{ gap: 12 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}>
                    <AppText style={{ fontFamily: fonts.semibold }}>
                      {t('Profile strength')}
                    </AppText>
                    <AppText
                      style={{
                        color: colors.primary,
                        fontFamily: fonts.displayBold,
                        fontSize: 17,
                      }}>
                      {profile.completeness}%
                    </AppText>
                  </View>
                  <AnimatedProgressBar progress={profile.completeness / 100} height={6} />
                  <Button
                    label={t('Edit profile')}
                    variant="outline"
                    onPress={() => router.push('/settings/profiles')}
                  />
                </Card>
              }
            />
          </ScrollBody>
        )}
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  settingsBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
