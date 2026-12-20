import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { catalogLookups, useCatalog, useUnreadCount } from '@/api/account';
import { useBanners, useFeed, useTalentMe, type FeedFilters } from '@/api/talent';
import { useSession } from '@/auth/session';
import { Wordmark } from '@/components/ui/Logo';
import { Bell, Search, SlidersHorizontal, X } from '@/components/icons';
import { ApprovalCard } from '@/components/common/ApprovalCard';
import {
  AppText,
  EmptyState,
  ErrorState,
  FadeInView,
  IconButton,
  ListSkeleton,
  PulseDot,
  ScalePressable,
  Screen,
  Segmented,
  mediaUrl,
  useTabBarPadding,
} from '@/components/ui';
import { countFilters, FilterSheet, loadFilters } from '@/features/listings/components/FilterSheet';
import { ListingCard } from '@/features/listings/components/ListingCard';
import { routeForDeepLink } from '@/lib/deepLinks';
import { greeting } from '@/lib/format';
import { useDebounced } from '@/hooks/useDebounced';
import { colors, fonts, radius, useScale } from '@/theme';

type FeedType = 'COLLAB' | 'CASTING';

/** Figma frames 18–19: home with Brand Collabs / Casting Calls feeds. */
export default function Home() {
  const { t } = useTranslation();
  const s = useScale();
  const tabPad = useTabBarPadding();
  const me = useTalentMe();
  const user = useSession((st) => st.user);
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const unread = useUnreadCount();
  const [type, setType] = useState<FeedType>('COLLAB');
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [filters, setFilters] = useState<Record<FeedType, FeedFilters>>(() => ({
    COLLAB: loadFilters('COLLAB'),
    CASTING: loadFilters('CASTING'),
  }));
  const [filterOpen, setFilterOpen] = useState(false);
  const q = useDebounced(query.trim());
  const active = filters[type];
  const feed = useFeed(type, { ...active, q: q.length >= 2 ? q : undefined });
  const banners = useBanners(type === 'COLLAB' ? 'COLLAB_FEED' : 'CASTING_FEED');

  const firstName = (me.data?.stageName || me.data?.displayName || user?.firstName || '').split(
    ' '
  )[0];
  const filterCount = countFilters(active);
  const open = (id: string) => router.push(`/listing/${id}`);

  const header = (
    <View>
      <FadeInView distance={8}>
        <AppText style={{ color: colors.textSecondary, fontSize: 13.5, marginTop: 10 }}>
          {firstName ? `${greeting()}, ${firstName}` : greeting()}
        </AppText>
        <AppText style={[styles.h, { fontSize: s(30), lineHeight: s(35), marginTop: 4 }]}>
          {t('Find your next')}
        </AppText>
        <AppText
          style={[
            styles.h,
            {
              fontFamily: fonts.displayHeavy,
              fontSize: s(30),
              lineHeight: s(35),
              color: colors.primary,
            },
          ]}>
          {t('great match.')}
        </AppText>
      </FadeInView>

      <View style={{ marginTop: 14 }}>
        <ApprovalCard kind="talent" status={me.data?.kycStatus} />
      </View>

      <View style={{ marginTop: 16 }}>
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { value: 'COLLAB', label: t('Brand Collabs') },
            { value: 'CASTING', label: t('Casting Calls') },
          ]}
        />
      </View>

      <View style={styles.searchRow}>
        <View style={[styles.search, searchFocused && styles.searchFocused]}>
          <Search
            size={18}
            color={searchFocused ? colors.ink : colors.textSecondary}
            strokeWidth={1.9}
          />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder={t('Search brands, roles, campaigns, cities')}
            placeholderTextColor={colors.textPlaceholder}
            style={styles.searchInput}
            returnKeyType="search"
            maxLength={80}
            accessibilityLabel={t('Search')}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={8}
              accessibilityLabel={t('Clear search')}>
              <X size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
        <ScalePressable
          style={styles.filter}
          scaleTo={0.94}
          onPress={() => setFilterOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={
            filterCount ? t('Filter, {{count}} active', { count: filterCount }) : t('Filter')
          }>
          <SlidersHorizontal size={16} color="#FFF" />
          <AppText
            maxFontSizeMultiplier={1.25}
            style={{ color: '#FFF', fontFamily: fonts.semibold, fontSize: 13.5 }}>
            {t('Filter')}
          </AppText>
          {filterCount ? (
            <View style={styles.filterBadge}>
              <AppText
                maxFontSizeMultiplier={1.15}
                style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: 10 }}>
                {filterCount}
              </AppText>
            </View>
          ) : null}
        </ScalePressable>
      </View>

      {banners.data?.items.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginTop: 14 }}
          contentContainerStyle={{ gap: 10 }}>
          {banners.data.items.map((banner) => (
            <ScalePressable
              key={banner.id}
              scaleTo={0.97}
              accessibilityRole="button"
              accessibilityLabel={banner.title}
              onPress={() =>
                banner.deepLink && router.push(routeForDeepLink(banner.deepLink, 'TALENT'))
              }
              style={styles.banner}>
              {mediaUrl(banner.image, 'w1280') ? (
                <Image
                  source={{ uri: mediaUrl(banner.image, 'w1280') ?? undefined }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  transition={200}
                />
              ) : null}
              <LinearGradient
                colors={['transparent', 'rgba(11,9,16,0.45)']}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
            </ScalePressable>
          ))}
        </ScrollView>
      ) : null}

      {feed.data ? (
        <AppText style={{ fontSize: 13, color: colors.textSecondary, marginTop: 12 }}>
          {feed.firstPage?.totalCapped
            ? t('{{count}}+ results', { count: feed.firstPage.total })
            : t('{{count}} results', { count: feed.firstPage?.total ?? feed.items.length })}
        </AppText>
      ) : null}

      <View style={styles.sectionHead}>
        <AppText variant="eyebrow" style={{ fontSize: 11, flexShrink: 1 }}>
          {t('Curated for you')}
        </AppText>
        <AppText style={{ fontSize: 13, color: colors.textSecondary, fontFamily: fonts.medium }}>
          {t('New matches')}
        </AppText>
      </View>
    </View>
  );

  return (
    <Screen>
      <View style={styles.top}>
        <Wordmark size={20} />
        <IconButton
          label={t('Notifications')}
          onPress={() => router.push('/notifications')}
          style={styles.bellBtn}>
          <Bell size={21} color={colors.text} strokeWidth={1.8} />
          {unread.data?.notifications ? (
            <View style={styles.bellDotWrap}>
              <PulseDot size={8} color={colors.primary} />
            </View>
          ) : null}
        </IconButton>
      </View>
      <FlashList
        data={feed.items}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: tabPad }}
        ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
        renderItem={({ item, index }) => (
          <ListingCard
            listing={item}
            dark={index === 0}
            lookups={lookups}
            onOpen={() => open(item.id)}
            onApply={() => open(item.id)}
          />
        )}
        onEndReached={feed.loadMore}
        onEndReachedThreshold={0.6}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefetching && !feed.isFetchingNextPage}
            onRefresh={() => void feed.refetch()}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          feed.isPending ? (
            <ListSkeleton count={2} height={260} />
          ) : feed.error && !feed.data ? (
            <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
          ) : (
            <EmptyState
              title={t('No matches yet')}
              body={t('Try another search or clear your filters.')}
              action={
                filterCount || query
                  ? {
                      label: t('Clear search and filters'),
                      onPress: () => {
                        setQuery('');
                        setFilters((f) => ({ ...f, [type]: {} }));
                      },
                    }
                  : undefined
              }
            />
          )
        }
        ListFooterComponent={
          feed.isFetchingNextPage ? <ListSkeleton count={1} height={220} /> : null
        }
      />
      <FilterSheet
        visible={filterOpen}
        type={type}
        catalog={catalog.data}
        value={active}
        onApply={(next) => setFilters((f) => ({ ...f, [type]: next }))}
        onClose={() => setFilterOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
  bellBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bellDotWrap: {
    position: 'absolute',
    top: 7,
    right: 7,
  },
  h: { fontFamily: fonts.displayBold, letterSpacing: -0.6, color: colors.ink },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 13,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchFocused: {
    borderColor: colors.ink,
    borderWidth: 1.5,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.text,
    padding: 0,
    height: 44,
  },
  filter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    height: 46,
  },
  filterBadge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    width: 280,
    height: 108,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.beige,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
    marginTop: 18,
    marginBottom: 10,
  },
});
