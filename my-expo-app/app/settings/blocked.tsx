import { UserX } from '@/components/icons';
import { useTranslation } from 'react-i18next';

import { useBlocks, useUnblockMember } from '@/api/account';
import { Button, EmptyState, Header, QueryView, Screen, ScrollBody } from '@/components/ui';
import { SettingsGroup, SettingsRow } from '@/features/settings/SettingsList';
import { longDate } from '@/lib/format';

/** Blocked accounts with unblock. */
export default function Blocked() {
  const { t } = useTranslation();
  const blocks = useBlocks();
  const unblock = useUnblockMember();
  return (
    <Screen>
      <Header title={t('Blocked accounts')} />
      <QueryView query={blocks}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={UserX}
              title={t('No blocked accounts')}
              body={t('People you block from a chat appear here.')}
            />
          ) : (
            <ScrollBody contentContainerStyle={{ paddingTop: 10 }}>
              <SettingsGroup title={t('BLOCKED')}>
                {data.items.map((b, i) => (
                  <SettingsRow
                    key={b.memberId}
                    first={i === 0}
                    icon={UserX}
                    title={t('Blocked member')}
                    subtitle={t('Since {{date}}', { date: longDate(b.blockedAt) })}
                    right={
                      <Button
                        label={t('Unblock')}
                        size="sm"
                        variant="outline"
                        fullWidth={false}
                        loading={unblock.isPending && unblock.variables === b.memberId}
                        onPress={() => unblock.mutate(b.memberId)}
                      />
                    }
                  />
                ))}
              </SettingsGroup>
            </ScrollBody>
          )
        }
      </QueryView>
    </Screen>
  );
}
