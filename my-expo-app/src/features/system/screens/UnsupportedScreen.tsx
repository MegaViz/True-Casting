import { ShieldAlert } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SignOutSheet } from '@/components/common/SignOutSheet';
import { SystemMessage } from '@/features/system/components/SystemMessage';
import { Button } from '@/components/ui';

/** Staff accounts work in the admin web panel, not in the app. */
export default function Unsupported() {
  const { t } = useTranslation();
  const [confirmLogout, setConfirmLogout] = useState(false);
  return (
    <>
      <SystemMessage
        icon={ShieldAlert}
        title={t('Use the admin panel')}
        body={t('Team accounts sign in on the True Casting admin panel on the web.')}
        footer={
          <Button label={t('Log out')} variant="outline" onPress={() => setConfirmLogout(true)} />
        }
      />
      <SignOutSheet visible={confirmLogout} onClose={() => setConfirmLogout(false)} />
    </>
  );
}
