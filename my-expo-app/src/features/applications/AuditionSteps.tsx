import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { AuditionStatus } from '@/api/types';
import { Tag } from '@/components/ui';

/** Audition status chips exactly as the PRD: Uploading → Uploaded (Failed → Retry) → Submitted → Viewed. */
export function AuditionSteps({ status }: { status: AuditionStatus | 'NONE' }) {
  const { t } = useTranslation();
  const order: AuditionStatus[] = ['UPLOADING', 'UPLOADED', 'SUBMITTED', 'VIEWED'];
  const reached = status === 'FAILED' ? 0 : order.indexOf(status as AuditionStatus);
  const labels: Record<AuditionStatus, string> = {
    UPLOADING: t('Uploading'),
    UPLOADED: t('Uploaded'),
    FAILED: t('Failed'),
    SUBMITTED: t('Submitted'),
    VIEWED: t('Viewed by casting team'),
  };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {order.map((step, i) => (
        <Tag
          key={step}
          size="xs"
          label={step === 'UPLOADED' && status === 'FAILED' ? labels.FAILED : labels[step]}
          tone={
            step === 'UPLOADED' && status === 'FAILED'
              ? 'declined'
              : i <= reached
                ? 'selected'
                : 'neutral'
          }
          bordered
        />
      ))}
    </View>
  );
}
