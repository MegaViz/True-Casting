import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useThreads } from '@/api/chat';
import { useBillingCatalog, useCompany, useInviteTalent, useMyListings } from '@/api/company';
import { errorMessage } from '@/api/errors';
import {
  AppText,
  BottomSheet,
  Button,
  EmptyState,
  ErrorState,
  InlineError,
  ListSkeleton,
  TextField,
} from '@/components/ui';
import { colors, fonts, radius } from '@/theme';
import { toast } from '@/store/toast';
import { UnlockSheet } from '@/components/common/UnlockChat';

/** Starts a conversation with a talent about one of the company's live posts. */
export function MessageTalent({
  talentId,
  talentName,
  visible,
  onClose,
  invitation = false,
}: {
  talentId: string;
  talentName: string;
  visible: boolean;
  onClose: () => void;
  invitation?: boolean;
}) {
  const { t } = useTranslation();
  const company = useCompany();
  const listings = useMyListings('LIVE');
  const threads = useThreads();
  const billing = useBillingCatalog();
  const invite = useInviteTalent();
  const [listingId, setListingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (invitation) {
      setListingId(null);
      setMessage('');
      setError(null);
    }
    onClose();
  };

  const go = (path: Href) => {
    onClose();
    router.push(path);
  };
  const choose = (id: string) => {
    if (invitation) {
      setListingId(id);
      return;
    }
    const thread = threads.items.find((th) => th.listing?.id === id && th.talent.id === talentId);
    onClose();
    if (thread) router.push(`/chat/${thread.id}`);
    else setListingId(id);
  };

  return (
    <>
      <BottomSheet
        visible={visible}
        onClose={close}
        eyebrow={t(invitation ? 'Invitation' : 'Message')}
        title={t('Which post is this about?')}
        footer={
          invitation && listingId ? (
            <Button
              label={t('Send invitation')}
              loading={invite.isPending}
              onPress={() => {
                setError(null);
                invite.mutate(
                  { listingId, talentId, message: message.trim() || undefined },
                  {
                    onSuccess: () => {
                      close();
                      toast.success(t('Invitation sent'));
                    },
                    onError: (e) => setError(errorMessage(e)),
                  }
                );
              }}
            />
          ) : undefined
        }>
        {company.data && !company.data.verified ? (
          <EmptyState
            title={t('Verify your company first')}
            body={t('Only verified companies can message talent.')}
            action={{
              label: t('Verify company'),
              onPress: () => go('/onboarding/company/verification'),
            }}
          />
        ) : listings.isPending ? (
          <ListSkeleton count={2} height={56} />
        ) : listings.error && !listings.data ? (
          <ErrorState error={listings.error} onRetry={() => void listings.refetch()} />
        ) : listings.items.length === 0 ? (
          <EmptyState
            title={t('No live posts')}
            body={t('A conversation belongs to one of your live posts.')}
            action={{ label: t('Post opportunity'), onPress: () => go('/company/listing/new') }}
          />
        ) : (
          <View style={styles.list}>
            {listings.items.map((listing, i) => (
              <Pressable
                key={listing.id}
                accessibilityRole="button"
                accessibilityState={invitation ? { selected: listing.id === listingId } : undefined}
                onPress={() => choose(listing.id)}
                style={[
                  styles.row,
                  i > 0 && styles.border,
                  invitation && listing.id === listingId && { backgroundColor: colors.primarySoft },
                ]}>
                <AppText style={{ fontFamily: fonts.medium }}>{listing.title}</AppText>
                <AppText variant="caption">
                  {listing.type === 'CASTING' ? t('Casting Call') : t('Brand Collab')}
                </AppText>
              </Pressable>
            ))}
            {listings.hasNextPage ? (
              <Button
                label={t('Load more')}
                variant="ghost"
                size="sm"
                onPress={listings.loadMore}
              />
            ) : null}
            {invitation && listingId ? (
              <View style={{ gap: 8, padding: 12 }}>
                <AppText variant="small">
                  {t('Chat uses {{count}} credits only after the talent accepts.', {
                    count: billing.data?.unlockCost ?? 1,
                  })}
                </AppText>
                <TextField
                  label={t('Message (optional)')}
                  value={message}
                  onChangeText={setMessage}
                  multiline
                  maxLength={500}
                />
                <InlineError message={error} />
              </View>
            ) : null}
          </View>
        )}
      </BottomSheet>
      {!invitation && listingId ? (
        // Keyed by post: each post needs its own idempotency key.
        <UnlockSheet
          key={listingId}
          listingId={listingId}
          talentId={talentId}
          talentName={talentName}
          visible
          onClose={() => setListingId(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    overflow: 'hidden',
    marginBottom: 8,
  },
  row: { padding: 16, gap: 3 },
  border: { borderTopWidth: 1, borderTopColor: colors.divider },
});
