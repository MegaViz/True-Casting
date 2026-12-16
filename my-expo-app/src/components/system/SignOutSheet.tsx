import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { signOut } from '@/auth/session';
import { AppText, BottomSheet, Button } from '@/components/ui';
import { colors } from '@/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** Confirmation sheet shown before signing out of the active profile. */
export function SignOutSheet({ visible, onClose }: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  return (
    <BottomSheet
      visible={visible}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={t('Sign Out')}
      footer={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button
            label={t('Cancel')}
            variant="outline"
            style={{ flex: 1 }}
            disabled={busy}
            onPress={onClose}
          />
          <Button
            label={t('Sign Out')}
            style={{ flex: 1 }}
            loading={busy}
            onPress={() => {
              setBusy(true);
              void signOut().finally(() => {
                setBusy(false);
                onClose();
              });
            }}
          />
        </View>
      }>
      <AppText style={{ color: colors.textSecondary, fontSize: 16 }}>
        {t(
          "Are you sure you want to sign out? You'll need to sign in again to access your account."
        )}
      </AppText>
    </BottomSheet>
  );
}
