import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useMe } from '@/api/account';
import { AppText, Button, Header, Screen, ScrollBody, TextField } from '@/components/ui';
import { errorMessage } from '@/api/errors';
import { toast } from '@/state/toast';

const MIN_LENGTH = 12;

/**
 * Encrypted chat backup (Q-X2 b): this install encrypts its decrypted history
 * with a passphrase only the member knows; the server keeps the sealed blob.
 */
export default function ChatBackupScreen() {
  const { t } = useTranslation();
  const me = useMe();
  const memberId = me.data?.user?.id;
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState<'backup' | 'restore' | null>(null);
  const ready = passphrase.length >= MIN_LENGTH && busy === null && Boolean(memberId);

  const run = async (kind: 'backup' | 'restore') => {
    if (!memberId) return;
    setBusy(kind);
    try {
      const { ensureMobileE2ee, mobileE2ee } = await import('@/e2ee/mobile');
      if (!(await ensureMobileE2ee(memberId)))
        throw new Error(
          t(
            'Encrypted chat is not available on this device right now. Restart the app and try again.'
          )
        );
      if (kind === 'backup') {
        await mobileE2ee().backup(passphrase);
        toast.success(t('Chat backup saved'));
      } else if (await mobileE2ee().restore(passphrase)) {
        toast.success(t('Chat history restored'));
      } else {
        toast.error(t('No backup found, or the passphrase is wrong'));
      }
      setPassphrase('');
    } catch (e) {
      toast.error(
        errorMessage(
          e,
          t("We couldn't reach your encrypted chats. Check your connection and try again.")
        )
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <Header title={t('Encrypted chat backup')} />
      <ScrollBody contentContainerStyle={{ paddingTop: 10, gap: 16 }}>
        <AppText>
          {t(
            'Your end-to-end encrypted messages can only be read on your devices. Save a backup locked with a passphrase to read them on a new device. We cannot recover a forgotten passphrase.'
          )}
        </AppText>
        <TextField
          label={t('Backup passphrase')}
          required
          error={
            passphrase.length > 0 && passphrase.length < MIN_LENGTH
              ? t('Use at least {{count}} characters.', { count: MIN_LENGTH })
              : undefined
          }
          value={passphrase}
          onChangeText={setPassphrase}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
        />
        <AppText variant="small">
          {t('At least {{count}} characters.', { count: MIN_LENGTH })}
        </AppText>
        <View style={{ gap: 10 }}>
          <Button
            label={t('Save backup')}
            onPress={() => void run('backup')}
            disabled={!ready}
            loading={busy === 'backup'}
          />
          <Button
            label={t('Restore history')}
            variant="outline"
            onPress={() => void run('restore')}
            disabled={!ready}
            loading={busy === 'restore'}
          />
        </View>
      </ScrollBody>
    </Screen>
  );
}
