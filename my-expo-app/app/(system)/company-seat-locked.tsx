import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SignOutSheet } from '@/components/system/SignOutSheet';
import { AppText, Button, Header, Screen, ScrollBody } from '@/components/ui';

export default function CompanySeatLocked() {
  const { t } = useTranslation();
  const [confirmLogout, setConfirmLogout] = useState(false);
  return (
    <Screen>
      <Header title={t('Company workspace unavailable')} />
      <ScrollBody contentContainerStyle={{ gap: 16 }}>
        <AppText>{t('Contact your company admin to restore your access.')}</AppText>
        <Button label={t('Get support')} onPress={() => router.push('/support' as Href)} />
        <Button label={t('Sign out')} variant="outline" onPress={() => setConfirmLogout(true)} />
      </ScrollBody>
      <SignOutSheet visible={confirmLogout} onClose={() => setConfirmLogout(false)} />
    </Screen>
  );
}
