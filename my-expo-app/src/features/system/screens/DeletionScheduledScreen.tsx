import { CalendarClock } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useCancelDeletion, useMe } from '@/api/account';
import { SignOutSheet } from '@/components/common/SignOutSheet';
import { SystemMessage } from '@/features/system/components/SystemMessage';
import { Button } from '@/components/ui';
import { longDate } from '@/lib/format';

/** Account deletion is scheduled (7-day grace): cancel by keeping the account. */
export default function DeletionScheduled() {
  const { t } = useTranslation();
  const me = useMe();
  const cancel = useCancelDeletion();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const when = longDate(me.data?.deletion?.scheduledFor);
  return (
    <>
      <SystemMessage
        icon={CalendarClock}
        title={t('Account deletion scheduled')}
        body={t(
          'Your account and data will be deleted on {{date}}. Until then you can keep your account and everything stays as it was.',
          { date: when }
        )}
        footer={
          <View style={{ gap: 12 }}>
            <Button
              label={t('Keep my account')}
              loading={cancel.isPending}
              onPress={() => cancel.mutate()}
            />
            <Button label={t('Log out')} variant="outline" onPress={() => setConfirmLogout(true)} />
          </View>
        }
      />
      <SignOutSheet visible={confirmLogout} onClose={() => setConfirmLogout(false)} />
    </>
  );
}
