import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { Star, X } from '@/components/icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { catalogLookups, useCatalog } from '@/api/account';
import { useShortlist, useShortlistItem } from '@/api/company';
import {
  AppText,
  Card,
  EmptyState,
  Header,
  IconButton,
  QueryView,
  RemoteAvatar,
  Screen,
} from '@/components/ui';
import { fonts, spacing } from '@/theme';

/** One shortlist with remove. */
export default function ShortlistDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const list = useShortlist(id);
  const item = useShortlistItem();
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);

  return (
    <Screen>
      <Header title={list.data?.name ?? t('Shortlist')} />
      <QueryView query={list}>
        {(data) => (
          <FlashList
            data={data.items}
            keyExtractor={(entry) => entry.talentId}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: spacing.gutter,
              paddingTop: 10,
              paddingBottom: 40,
            }}
            ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            ListEmptyComponent={
              <EmptyState
                icon={Star}
                title={t('Nothing saved yet')}
                body={t('Save talent from search or from an applicant.')}
              />
            }
            renderItem={({ item: entry }) => {
              const name =
                entry.profile?.stageName || entry.profile?.displayName || t('Profile hidden');
              return (
                <Card
                  onPress={
                    entry.profile
                      ? () => router.push(`/company/talent/${entry.talentId}`)
                      : undefined
                  }
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <RemoteAvatar
                    media={entry.profile?.profilePhoto}
                    name={name}
                    size={52}
                    rounded={16}
                  />
                  <View style={{ flex: 1 }}>
                    <AppText style={{ fontFamily: fonts.semibold, fontSize: 16 }}>{name}</AppText>
                    <AppText variant="small">
                      {[
                        entry.profile?.categoryCodes.map(lookups.category).slice(0, 2).join(', '),
                        lookups.city(entry.profile?.cityId),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </AppText>
                    {entry.note ? <AppText variant="caption">{entry.note}</AppText> : null}
                  </View>
                  <IconButton
                    label={t('Remove from shortlist')}
                    onPress={() =>
                      item.mutate({
                        shortlistId: data.id,
                        talentId: entry.talentId,
                        remove: true,
                      })
                    }>
                    <X size={20} />
                  </IconButton>
                </Card>
              );
            }}
          />
        )}
      </QueryView>
    </Screen>
  );
}
