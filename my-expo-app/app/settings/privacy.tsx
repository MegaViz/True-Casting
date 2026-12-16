import { Download, FileText, Smartphone } from '@/components/icons';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useRequestExport, useRevokeSession, useSessions } from '@/api/account';
import { AppText, Button, Header, NoteBox, Screen, ScrollBody } from '@/components/ui';
import { SettingsGroup, SettingsRow } from '@/features/settings/SettingsList';
import { relativeStamp } from '@/lib/format';
import { openWebPage } from '@/lib/links';
import { colors } from '@/theme';

/** Privacy controls: contact masking explained, signed-in devices, data export. */
export default function Privacy() {
  const { t } = useTranslation();
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const exportData = useRequestExport();

  return (
    <Screen>
      <Header title={t('Privacy controls')} />
      <ScrollBody contentContainerStyle={{ paddingTop: 10, gap: 24 }}>
        <NoteBox>
          <AppText style={{ color: '#5B4A50', lineHeight: 22 }}>
            {t(
              'Phone numbers, emails, social handles and links stay hidden in chat until you are selected. Companies never see your contact details on your profile.'
            )}
          </AppText>
        </NoteBox>

        <SettingsGroup title={t('SIGNED-IN DEVICES')}>
          {(sessions.data?.items ?? []).map((s, i) => (
            <SettingsRow
              key={s.family}
              first={i === 0}
              icon={Smartphone}
              title={s.current ? t('This device') : (s.userAgent ?? s.clientKind)}
              subtitle={t('Last active {{when}}', { when: relativeStamp(s.lastUsedAt) })}
              right={
                s.current ? undefined : (
                  <Button
                    label={t('Sign out')}
                    size="sm"
                    variant="outline"
                    fullWidth={false}
                    loading={revoke.isPending && revoke.variables === s.family}
                    onPress={() => revoke.mutate(s.family)}
                  />
                )
              }
            />
          ))}
          {sessions.isPending ? <View style={{ height: 60 }} /> : null}
        </SettingsGroup>

        <SettingsGroup title={t('YOUR DATA')}>
          <SettingsRow
            first
            icon={Download}
            title={t('Download my data')}
            subtitle={t('We email you a link to a copy of your data')}
            right={
              <Button
                label={t('Request')}
                size="sm"
                variant="outline"
                fullWidth={false}
                loading={exportData.isPending}
                onPress={() => exportData.mutate()}
              />
            }
          />
          <SettingsRow
            icon={FileText}
            title={t('Privacy Policy')}
            onPress={() => void openWebPage('privacy')}
          />
          <SettingsRow
            icon={FileText}
            title={t('Terms & Conditions')}
            onPress={() => void openWebPage('terms')}
          />
        </SettingsGroup>
        <AppText variant="caption" style={{ color: colors.textMuted, textAlign: 'center' }}>
          {t('True Casting uses no advertising or tracking SDKs.')}
        </AppText>
      </ScrollBody>
    </Screen>
  );
}
