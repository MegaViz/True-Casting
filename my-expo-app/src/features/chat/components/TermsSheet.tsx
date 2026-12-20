import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useProposeTerms } from '@/api/chat';
import { errorMessage, isApiError } from '@/api/errors';
import { BottomSheet, Button, DateField, InlineError, TextField } from '@/components/ui';
import { paiseToInput, toPaise } from '@/lib/format';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { length } from '@truecasting/validation';

/** Company logs agreed terms in the chat (amount, deliverables, dates). */
export function TermsSheet({
  threadId,
  visible,
  onClose,
}: {
  threadId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const propose = useProposeTerms(threadId);
  const [amount, setAmount] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      amount: { label: 'Amount', required: true },
      deliverables: {
        label: 'Deliverables',
        required: true,
        rules: [length('Deliverables', { min: 3, max: 2000 })],
      },
      end: {
        label: 'End date',
        rules: [
          (v: string) =>
            start && v < start ? 'The end date must be on or after the start date.' : undefined,
        ],
      },
    },
    { amount, deliverables, end: end ?? '' }
  );

  const submit = () => {
    setError(null);
    if (!form.validate()) return;
    const paise = toPaise(amount);
    if (!paise) return;
    propose.mutate(
      {
        amountPaise: paise,
        deliverables: deliverables.trim(),
        startDate: start ?? undefined,
        endDate: end ?? undefined,
        notes: notes.trim() || undefined,
      },
      {
        onSuccess: onClose,
        onError: (e) => {
          if (!(isApiError(e) && form.setServerErrors(e.fieldErrors))) setError(errorMessage(e));
        },
      }
    );
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      eyebrow={t('Agreed terms')}
      title={t('Log agreed terms')}
      footer={<Button label={t('Send to talent')} loading={propose.isPending} onPress={submit} />}>
      <View style={{ gap: 14 }}>
        <TextField
          label={t('Amount (₹)')}
          required
          {...form.field('amount')}
          value={amount ? `₹${amount}` : ''}
          onChangeText={(v) => {
            const paise = toPaise(v);
            setAmount(paise ? paiseToInput(paise) : '');
            setError(null);
          }}
          keyboardType="number-pad"
        />
        <TextField
          label={t('Deliverables')}
          required
          {...form.field('deliverables')}
          value={deliverables}
          onChangeText={(v) => {
            setDeliverables(v);
            setError(null);
          }}
          placeholder={t('1 Reel + 2 Stories')}
          multiline
          maxLength={2000}
        />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <DateField
            label={t('Start date')}
            value={start}
            onChange={(v) => {
              setStart(v);
              setError(null);
            }}
            containerStyle={{ flex: 1 }}
          />
          <DateField
            label={t('End date')}
            value={end}
            error={form.errors.end}
            minimumDate={start ? new Date(`${start}T00:00:00`) : undefined}
            onChange={(v) => {
              setEnd(v);
              setError(null);
              form.touch('end');
            }}
            containerStyle={{ flex: 1 }}
          />
        </View>
        <TextField
          label={t('Notes (optional)')}
          value={notes}
          onChangeText={(v) => {
            setNotes(v);
            setError(null);
          }}
          multiline
          maxLength={2000}
        />
        <InlineError message={error} />
      </View>
    </BottomSheet>
  );
}
