import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useThreads, useUnlockChat } from '@/api/chat';
import { newId } from '@/api/client';
import { useBillingCatalog, useWallet } from '@/api/company';
import { errorMessage, hasCode } from '@/api/errors';
import { AppText, BottomSheet, Button, InlineError, NoteBox } from '@/components/ui';
import { openWebPage } from '@/lib/links';
import { colors, fonts } from '@/theme';

/**
 * Unlock chat (1 credit, stays open for this talent on this listing; refunded
 * when the talent does not reply in 72 hours). Purchases happen on the web.
 */
export function useUnlockFlow(listingId: string, talentId: string) {
  const threads = useThreads();
  const existing = threads.items.find(
    (th) => th.listing?.id === listingId && th.talent.id === talentId
  );
  const [open, setOpen] = useState(false);
  const start = () => {
    if (existing) router.push(`/chat/${existing.id}`);
    else setOpen(true);
  };
  return { existing, start, open, close: () => setOpen(false) };
}

export function UnlockSheet({
  listingId,
  talentId,
  talentName,
  visible,
  onClose,
}: {
  listingId: string;
  talentId: string;
  talentName: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const wallet = useWallet();
  const pricing = useBillingCatalog();
  const unlock = useUnlockChat();
  const key = useRef(newId());
  const [error, setError] = useState<string | null>(null);
  const [short, setShort] = useState(false);
  const cost = pricing.data?.unlockCost ?? 1;
  const hours = pricing.data?.refundWindowHours ?? 72;
  const balance = wallet.data?.balance;
  const insufficient = short || (balance !== undefined && balance < cost);

  const run = () => {
    setError(null);
    unlock.mutate(
      { listingId, talentId, idempotencyKey: key.current },
      {
        onSuccess: ({ thread }) => {
          onClose();
          router.push(`/chat/${thread.id}`);
        },
        onError: (e) => {
          if (hasCode(e, 'INSUFFICIENT_CREDITS')) setShort(true);
          else setError(errorMessage(e));
        },
      }
    );
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      eyebrow={t('Unlock chat')}
      title={t('Message {{name}}', { name: talentName })}
      footer={
        insufficient ? (
          <Button
            label={t('Buy credits on the website')}
            onPress={() => void openWebPage('company/wallet/buy')}
          />
        ) : (
          <Button
            label={t('Unlock for {{count}} credit', { count: cost })}
            loading={unlock.isPending}
            onPress={run}
          />
        )
      }>
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText style={{ color: colors.textSecondary }}>{t('Cost')}</AppText>
          <AppText style={{ fontFamily: fonts.bold }}>
            {t('{{count}} credit', { count: cost })}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText style={{ color: colors.textSecondary }}>{t('Your balance')}</AppText>
          <AppText style={{ fontFamily: fonts.bold }}>{balance ?? '—'}</AppText>
        </View>
        <NoteBox tone="beige">
          <AppText style={{ color: colors.textSecondary, lineHeight: 21 }}>
            {t(
              'The chat stays open for this talent on this listing at no extra cost. If they do not reply within {{hours}} hours, the credit is refunded.',
              { hours }
            )}
          </AppText>
        </NoteBox>
        {insufficient ? (
          <NoteBox>
            <AppText style={{ color: '#5B4A50', lineHeight: 21 }}>
              {t(
                'Not enough credits. Credit packs and plans are sold on the True Casting website; your balance updates here right away.'
              )}
            </AppText>
          </NoteBox>
        ) : null}
        <InlineError message={error} />
      </View>
    </BottomSheet>
  );
}
