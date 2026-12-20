import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useSubmitRepresentativeId } from '@/api/company';
import { errorMessage } from '@/api/errors';
import { AppText, BottomSheet, Button, InlineError, Segmented, TextField } from '@/components/ui';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { toast } from '@/store/toast';
import { UploadSlot } from '@/upload/UploadSlot';

/** Representative ID (MC-24): optional; it does not block any feature. */
export function RepresentativeIdSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const submit = useSubmitRepresentativeId();
  const [docType, setDocType] = useState<'AADHAAR' | 'PAN'>('AADHAAR');
  const [last4, setLast4] = useState('');
  const [docMediaId, setDocMediaId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      last4: {
        label: 'Last 4 characters',
        required: true,
        rules: [
          (v: string) =>
            /^[0-9A-Z]{4}$/.test(v)
              ? undefined
              : 'Enter exactly 4 letters or digits from the end of the ID number.',
        ],
      },
    },
    { last4 }
  );

  const send = async () => {
    setError(null);
    if (!form.validate()) return;
    if (!docMediaId) return setError(t('Upload a clear photo of the ID to continue.'));
    try {
      await submit.mutateAsync({ docType, idLast4: last4, docMediaId });
      toast.success(t('Sent for review'));
      setDocMediaId(null);
      setLast4('');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('Representative ID')}>
      <View style={{ gap: 12 }}>
        <AppText variant="small">
          {t('An ID of the person who manages this account. It helps talent trust your posts.')}
        </AppText>
        <Segmented
          height={40}
          options={[
            { value: 'AADHAAR', label: 'Aadhaar' },
            { value: 'PAN', label: 'PAN' },
          ]}
          value={docType}
          onChange={(value) => {
            setDocType(value);
            setLast4('');
          }}
        />
        <UploadSlot
          kind="KYC_DOC"
          source="document"
          title={t('Photo of the ID')}
          subtitle={t('Clear and readable')}
          done={Boolean(docMediaId)}
          onUploaded={(media) => setDocMediaId(media.id)}
        />
        <TextField
          label={t('Last 4 characters')}
          required
          {...form.field('last4')}
          value={last4}
          onChangeText={(v) =>
            setLast4(
              v
                .replace(/[^0-9A-Za-z]/g, '')
                .toUpperCase()
                .slice(0, 4)
            )
          }
          autoCapitalize="characters"
          maxLength={4}
        />
        <InlineError message={error} />
        <Button
          label={t('Submit for review')}
          loading={submit.isPending}
          onPress={() => void send()}
        />
      </View>
    </BottomSheet>
  );
}
