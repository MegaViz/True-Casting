import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useNotificationPreferences, useSaveNotificationPreferences } from '@/api/account';
import type { NotificationCategory, NotificationChannel } from '@/api/types';
import { errorMessage } from '@/api/errors';
import { useSession } from '@/auth/session';
import {
  AppText,
  Header,
  InlineError,
  NoteBox,
  QueryView,
  Screen,
  ScrollBody,
  Toggle,
} from '@/components/ui';
import { SettingsGroup } from '@/features/settings/SettingsList';
import { colors, fonts } from '@/theme';

const CATEGORY_LABEL: Record<NotificationCategory, string> = {
  APPLICATION_STATUS: 'Application updates',
  MESSAGES: 'New messages',
  MATCHES: 'New opportunity matches',
  VERIFICATION: 'Verification results',
  BILLING: 'Credits and invoices',
  MARKETING: 'News and offers',
  ACCOUNT: 'Account and security',
};
const CHANNEL_LABEL: Record<NotificationChannel, string> = {
  PUSH: 'Push',
  WHATSAPP: 'WhatsApp',
  EMAIL: 'Email',
};

/** Notification preferences per category and channel (`/me/notification-preferences`). */
export default function NotificationSettings() {
  const { t } = useTranslation();
  const prefs = useNotificationPreferences();
  const save = useSaveNotificationPreferences();
  const hasPhone = useSession((state) => !!state.user?.phone);

  return (
    <Screen>
      <Header title={t('Notifications')} />
      <QueryView query={prefs}>
        {(data) => {
          const categories = [...new Set(data.items.map((p) => p.category))];
          const set = (
            category: NotificationCategory,
            channel: NotificationChannel,
            enabled: boolean
          ) =>
            save.mutate(
              data.items.map((p) =>
                p.category === category && p.channel === channel ? { ...p, enabled } : p
              )
            );
          return (
            <ScrollBody contentContainerStyle={{ paddingTop: 10, gap: 20 }}>
              <NoteBox tone="beige">
                <AppText style={{ color: colors.textSecondary, lineHeight: 21 }}>
                  {t(
                    'Everything also appears in the in-app notification centre. Push and WhatsApp alerts start when they are switched on for your region.'
                  )}
                </AppText>
              </NoteBox>
              {!hasPhone ? (
                <AppText variant="small">
                  {t('WhatsApp needs a phone number on your account.')}
                </AppText>
              ) : null}
              <InlineError message={save.error ? errorMessage(save.error) : null} />
              {categories.map((category) => (
                <SettingsGroup key={category} title={t(CATEGORY_LABEL[category]).toUpperCase()}>
                  {data.items
                    .filter((p) => p.category === category)
                    .map((p, i) => (
                      <View
                        key={p.channel}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingHorizontal: 18,
                          paddingVertical: 14,
                          borderTopWidth: i ? 1 : 0,
                          borderTopColor: colors.divider,
                        }}>
                        <AppText style={{ flex: 1, fontFamily: fonts.medium }}>
                          {t(CHANNEL_LABEL[p.channel])}
                        </AppText>
                        <Toggle
                          value={p.enabled}
                          disabled={save.isPending || (p.channel === 'WHATSAPP' && !hasPhone)}
                          label={`${t(CATEGORY_LABEL[category])}, ${t(CHANNEL_LABEL[p.channel])}`}
                          onChange={(v) => set(category, p.channel, v)}
                        />
                      </View>
                    ))}
                </SettingsGroup>
              ))}
            </ScrollBody>
          );
        }}
      </QueryView>
    </Screen>
  );
}
