import { Wrench } from '@/components/icons';
import { useTranslation } from 'react-i18next';

import { useAppConfig } from '@/api/account';
import { SystemMessage } from '@/features/system/components/SystemMessage';
import { Button } from '@/components/ui';

export default function Maintenance() {
  const { t } = useTranslation();
  const config = useAppConfig();
  return (
    <SystemMessage
      icon={Wrench}
      title={t('We will be right back')}
      body={
        config.data?.maintenanceMessage ??
        t('True Casting is under scheduled maintenance. Please try again in a little while.')
      }
      footer={
        <Button
          label={t('Try again')}
          loading={config.isFetching}
          onPress={() => void config.refetch()}
        />
      }
    />
  );
}
