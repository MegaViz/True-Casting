import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import {
  useInvitationAction,
  type MyInvitation,
  useMyInvitations,
} from '@/features/applications/services/invitations';
import { AppText, Button, Card, ErrorState, InlineError, ListSkeleton } from '@/components/ui';
import { shortDate } from '@/lib/format';

function InvitationCard({ invite }: { invite: MyInvitation }) {
  const { t } = useTranslation();
  const action = useInvitationAction(invite.id);
  const [error, setError] = useState<string | null>(null);
  const respond = (decision: 'accept' | 'decline') => {
    setError(null);
    action.mutate(decision, {
      onSuccess: (result) => {
        if (result.threadId) router.push(`/chat/${result.threadId}`);
      },
      onError: (e) => setError(errorMessage(e)),
    });
  };
  const listing = invite.listing;
  const confirmDecline = () => {
    Alert.alert(
      t('Decline invitation?'),
      t('Declining "{{title}}" will notify the company and cannot be undone.', {
        title: listing?.title ?? t('this invitation'),
      }),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Decline'), style: 'destructive', onPress: () => respond('decline') },
      ]
    );
  };
  return (
    <Card style={{ gap: 8 }}>
      <AppText variant="title">{listing?.title ?? t('Post removed')}</AppText>
      <AppText variant="small">
        {[listing?.company.name, t('Expires {{date}}', { date: shortDate(invite.expiresAt) })]
          .filter(Boolean)
          .join(' · ')}
      </AppText>
      {invite.message ? <AppText>{invite.message}</AppText> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {listing ? (
          <Button
            size="sm"
            variant="ghost"
            label={t('View')}
            onPress={() => router.push(`/listing/${listing.id}`)}
          />
        ) : null}
        <Button
          size="sm"
          variant="outline"
          label={t('Decline')}
          disabled={action.isPending}
          onPress={confirmDecline}
        />
        <Button
          size="sm"
          label={t('Accept')}
          disabled={action.isPending || !listing}
          onPress={() => respond('accept')}
        />
      </View>
      <InlineError message={error} />
    </Card>
  );
}

export function Invitations() {
  const { t } = useTranslation();
  const list = useMyInvitations();
  const open = list.items.filter(
    (item) => item.status === 'PENDING' && Date.parse(item.expiresAt) > list.dataUpdatedAt
  );
  if (list.isPending) return <ListSkeleton count={1} height={100} />;
  if (list.error && !list.data)
    return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
  if (!open.length && !list.hasNextPage) return null;
  return (
    <View style={{ gap: 12, marginTop: 16 }}>
      <AppText variant="h2">{t('Invitations')}</AppText>
      {open.map((item) => (
        <InvitationCard key={item.id} invite={item} />
      ))}
      {list.hasNextPage ? (
        <Button
          label={t('Load more invitations')}
          variant="ghost"
          loading={list.isFetchingNextPage}
          onPress={list.loadMore}
        />
      ) : null}
    </View>
  );
}
