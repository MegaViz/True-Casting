import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { FolderKanban, Plus } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';

import { useMyListings } from '@/api/company';
import type { ListingStatus, ListingType } from '@/api/types';
import {
  EmptyState,
  ErrorState,
  Header,
  IconButton,
  ListSkeleton,
  Screen,
  Segmented,
  SelectChip,
  useTabBarPadding,
} from '@/components/ui';
import { ListingRow } from '@/features/company/components/ListingRow';
import { colors } from '@/theme';

const FILTERS: { value: ListingStatus | undefined; label: string }[] = [
  { value: undefined, label: 'All' },
  { value: 'LIVE', label: 'Live' },
  { value: 'UNDER_REVIEW', label: 'Under review' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'COMPLETED', label: 'Completed' },
];

/** My listings by status (§R4). */
export default function Listings() {
  const { t } = useTranslation();
  const tabPad = useTabBarPadding();
  const [type, setType] = useState<ListingType>('COLLAB');
  const [status, setStatus] = useState<ListingStatus | undefined>(undefined);
  const list = useMyListings(status, type);

  return (
    <Screen>
      <Header
        title={t('My listings')}
        back={false}
        right={
          <IconButton
            label={t('Post opportunity')}
            onPress={() => router.push('/company/listing/new')}>
            <Plus size={22} color={colors.primary} />
          </IconButton>
        }
      />
      <View style={{ paddingHorizontal: 16, paddingTop: 4 }}>
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { value: 'COLLAB', label: t('Brand collabs') },
            { value: 'CASTING', label: t('Casting calls') },
          ]}
        />
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 6 }}>
          {FILTERS.map((f) => (
            <SelectChip
              key={f.label}
              size="sm"
              label={t(f.label)}
              selected={status === f.value}
              onPress={() => setStatus(f.value)}
            />
          ))}
        </ScrollView>
      </View>
      <FlashList
        data={list.items}
        keyExtractor={(l) => l.id}
        contentContainerStyle={{ padding: 16, paddingBottom: tabPad }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        renderItem={({ item }) => <ListingRow listing={item} />}
        onEndReached={list.loadMore}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => void list.refetch()}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          list.isPending ? (
            <ListSkeleton count={3} height={120} />
          ) : list.error && !list.data ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <EmptyState
              icon={FolderKanban}
              title={type === 'CASTING' ? t('No casting calls here') : t('No brand collabs here')}
              body={t('Post a brand collab or casting call to start receiving applications.')}
              action={{
                label: t('Post opportunity'),
                onPress: () => router.push('/company/listing/new'),
              }}
            />
          )
        }
      />
    </Screen>
  );
}
