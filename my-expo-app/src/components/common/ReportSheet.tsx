import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCreateReport } from '@/api/account';
import type { ReportReason, ReportTargetType } from '@/api/types';
import { AppText, BottomSheet, Button, Radio, TextField } from '@/components/ui';
import { colors, fonts, radius } from '@/theme';

/** Figma frame 29 reasons mapped to the API's report reasons. */
const REASONS: { label: string; reason: ReportReason }[] = [
  { label: 'Inappropriate or abusive language', reason: 'ABUSIVE_LANGUAGE' },
  { label: 'Harassment', reason: 'HARASSMENT' },
  { label: 'Fake profile or scam', reason: 'FAKE_PROFILE' },
  { label: 'Asking for money or payment', reason: 'SCAM' },
  { label: 'Misleading or fake listing', reason: 'SCAM' },
  { label: 'Spam', reason: 'SPAM' },
  { label: 'Other', reason: 'OTHER' },
];

/** "Trust & safety — Report a concern" sheet for chats, profiles and listings. */
export function ReportSheet({
  visible,
  onClose,
  targetType,
  targetId,
  evidence,
}: {
  visible: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  /** End-to-end encrypted chat: decrypted messages sent with the report. */
  evidence?: { messageId: string; text: string }[];
}) {
  const { t } = useTranslation();
  const report = useCreateReport();
  const [index, setIndex] = useState<number | null>(null);
  const [details, setDetails] = useState('');

  const close = () => {
    setIndex(null);
    setDetails('');
    onClose();
  };

  const submit = () => {
    const choice = index === null ? null : REASONS[index];
    if (!choice) return;
    const note = [choice.reason === 'SCAM' ? choice.label : null, details.trim() || null]
      .filter(Boolean)
      .join(' — ');
    report.mutate(
      {
        targetType,
        targetId,
        reason: choice.reason,
        details: note || undefined,
        ...(evidence?.length ? { evidence } : {}),
      },
      { onSuccess: close }
    );
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      eyebrow={t('Trust & safety')}
      title={t('Report a concern')}
      footer={
        <Button
          label={t('Submit report')}
          disabled={index === null}
          loading={report.isPending}
          onPress={submit}
        />
      }>
      <View style={styles.list}>
        {REASONS.map((r, i) => (
          <Pressable
            key={r.label}
            accessibilityRole="radio"
            accessibilityState={{ selected: index === i }}
            onPress={() => setIndex(i)}
            style={[styles.row, i > 0 && styles.border]}>
            <Radio selected={index === i} />
            <AppText style={{ fontSize: 15.5, flex: 1 }}>{t(r.label)}</AppText>
          </Pressable>
        ))}
      </View>
      <AppText style={{ fontFamily: fonts.medium, fontSize: 17, marginTop: 20, marginBottom: 12 }}>
        {t('Optional details')}
      </AppText>
      <TextField
        multiline
        value={details}
        onChangeText={setDetails}
        maxLength={1000}
        placeholder={t('Tell us what happened')}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    minHeight: 58,
  },
  border: { borderTopWidth: 1, borderTopColor: colors.divider },
});
