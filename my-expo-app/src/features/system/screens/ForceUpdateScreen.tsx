import * as Linking from 'expo-linking';
import * as Application from 'expo-application';
import { DownloadCloud } from '@/components/icons';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { useAppConfig } from '@/api/account';
import { SystemMessage } from '@/features/system/components/SystemMessage';
import { Button } from '@/components/ui';
import { env } from '@/config/env';
import { appStoreUrl } from '@/lib/storeLinks';

export default function ForceUpdate() {
  const { t } = useTranslation();
  const { data } = useAppConfig();
  const open = async () => {
    const fallback = `${(data?.links.website ?? 'https://truecasting.in').replace(/\/+$/, '')}/download`;
    const store = appStoreUrl(Platform.OS, Application.applicationId, env.iosAppStoreId);
    if (store) {
      const opened = await Linking.openURL(store).then(
        () => true,
        () => false
      );
      if (opened) return;
    }
    await Linking.openURL(fallback);
  };
  return (
    <SystemMessage
      icon={DownloadCloud}
      title={t('Update required')}
      body={t('This version of True Casting is no longer supported. Update the app to keep going.')}
      footer={<Button label={t('Update now')} onPress={() => void open()} />}
    />
  );
}
