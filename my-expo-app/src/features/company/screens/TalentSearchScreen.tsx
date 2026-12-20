import { FlashList } from '@shopify/flash-list';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, TextInput, View } from 'react-native';

import { catalogLookups, useCatalog } from '@/api/account';
import { useShortlists, useTalentSearch } from '@/api/company';
import type { TalentSearchFilters, TalentSearchResult } from '@/api/types';
import { CompanyTopBar } from '@/components/layout/CompanyTopBar';
import { ArrowRight, Search, SlidersHorizontal, X } from '@/components/icons';
import {
  AppText,
  EmptyState,
  ErrorState,
  FadeInView,
  ListSkeleton,
  ScalePressable,
  Screen,
  Segmented,
  useTabBarPadding,
} from '@/components/ui';
import {
  TalentCard,
  type TalentSegment,
} from '@/features/company/components/talent-search/TalentCard';
import { TalentFilterSheet } from '@/features/company/components/talent-search/TalentFilterSheet';
import { useDebounced } from '@/hooks/useDebounced';
import { colors, fonts, gradients, radius } from '@/theme';

/** Figma "Find talent": Creators / Cast, per-segment filters, shortlist bar and a 2-column grid. */
export default function TalentSearch() {
  const { t } = useTranslation();
  const tabPad = useTabBarPadding();
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const shortlists = useShortlists();
  const [segment, setSegment] = useState<TalentSegment>('CREATOR');
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [filters, setFilters] = useState<TalentSearchFilters>({ sort: 'relevance' });
  const [draft, setDraft] = useState<TalentSearchFilters>(filters);
  const [open, setOpen] = useState(false);
  const q = useDebounced(query.trim());

  // The segment narrows the categories to the creator or the casting track.
  const trackCodes = useMemo(() => {
    const want = segment === 'CREATOR' ? ['CREATOR', 'BOTH'] : ['CASTING', 'BOTH'];
    return (catalog.data?.categories ?? [])
      .filter((c) => c.kind === 'TALENT' && c.track && want.includes(c.track))
      .map((c) => c.code);
  }, [catalog.data, segment]);
  const effective: TalentSearchFilters = {
    ...filters,
    categories: filters.categories ?? (trackCodes.length ? trackCodes.join(',') : undefined),
    q: q.length >= 2 ? q : undefined,
  };
  const list = useTalentSearch(effective);
  const savedLists = shortlists.data?.items ?? [];
  const shortlistedCount = savedLists.reduce((n, s) => n + s.itemsCount, 0);
  const names = [
    ...new Set(savedLists.flatMap((item) => (item.preview ?? []).map((preview) => preview.name))),
  ].slice(0, 2);

  const switchSegment = (value: TalentSegment) => {
    setSegment(value);
    setFilters({ sort: 'relevance' });
  };

  const chips: { key: string; label: string; clear: () => void }[] = [];
  const addChip = (key: string, label: string, patch: Partial<TalentSearchFilters>) =>
    chips.push({
      key,
      label,
      clear: () => setFilters((f) => ({ ...f, ...patch })),
    });
  if (filters.kycApproved === 'true')
    addChip('kyc', t('Verified only'), { kycApproved: undefined });
  if (filters.city) addChip('city', lookups.city(filters.city) ?? '', { city: undefined });
  if (filters.categories)
    addChip('cat', lookups.category(filters.categories) ?? '', { categories: undefined });
  if (filters.languages)
    addChip('lang', lookups.language(filters.languages) ?? '', { languages: undefined });

  const renderItem = useCallback(
    ({ item }: { item: TalentSearchResult }) => (
      <TalentCard
        item={item}
        segment={segment}
        lookups={lookups}
        onPress={() => router.push(`/company/talent/${item.id}`)}
      />
    ),
    [lookups, segment]
  );

  return (
    <Screen>
      <CompanyTopBar />
      <FadeInView distance={8} style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <AppText variant="eyebrow">{t('Discover')}</AppText>
        <AppText style={styles.h1}>{t('Find talent')}</AppText>
        <View style={styles.searchRow}>
          <View style={[styles.search, searchFocused && styles.searchFocused]}>
            <Search size={18} color={searchFocused ? colors.ink : colors.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder={t('Search by name, skill or city')}
              placeholderTextColor={colors.textPlaceholder}
              style={styles.searchInput}
              accessibilityLabel={t('Search talent')}
            />
          </View>
          <ScalePressable
            style={styles.filter}
            scaleTo={0.92}
            accessibilityRole="button"
            accessibilityLabel={t('Filter')}
            onPress={() => {
              setDraft(filters);
              setOpen(true);
            }}>
            <SlidersHorizontal size={18} color="#FFF" />
          </ScalePressable>
        </View>
        <View style={{ marginTop: 10 }}>
          <Segmented
            value={segment}
            onChange={switchSegment}
            options={[
              { value: 'CREATOR', label: t('Creators') },
              { value: 'CAST', label: t('Cast') },
            ]}
          />
        </View>
      </FadeInView>
      <FlashList
        data={list.items}
        keyExtractor={(x) => x.id}
        numColumns={2}
        contentContainerStyle={{ paddingHorizontal: 11, paddingTop: 16, paddingBottom: tabPad }}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 14, paddingHorizontal: 5 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              {list.isPending ? null : (
                <View style={styles.chip}>
                  <AppText style={styles.chipText}>
                    {t('{{count}} results', { count: list.firstPage?.total ?? 0 })}
                    {list.firstPage?.totalCapped ? '+' : ''}
                  </AppText>
                </View>
              )}
              {chips.map((c) => (
                <ScalePressable
                  key={c.key}
                  scaleTo={0.94}
                  accessibilityRole="button"
                  accessibilityLabel={t('Remove filter {{name}}', { name: c.label })}
                  onPress={c.clear}
                  style={[styles.chip, { flexDirection: 'row', gap: 4 }]}>
                  <AppText style={styles.chipText}>{c.label}</AppText>
                  <X size={11} color={colors.textSecondary} />
                </ScalePressable>
              ))}
            </View>
            {shortlistedCount > 0 ? (
              <ScalePressable
                accessibilityRole="button"
                scaleTo={0.985}
                onPress={() => router.push('/company/shortlists')}
                style={styles.shortbarWrap}>
                <LinearGradient
                  colors={gradients.velvetCrimson}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.shortbar}>
                  <View style={{ flex: 1 }}>
                    <AppText
                      style={{
                        color: colors.spotlight,
                        fontFamily: fonts.bold,
                        fontSize: 10,
                        letterSpacing: 1.4,
                      }}>
                      {t('SHORTLISTED')}
                    </AppText>
                    <AppText
                      style={{
                        color: '#FFF',
                        fontSize: 13,
                        marginTop: 2,
                        fontFamily: fonts.medium,
                      }}>
                      {[...names, t('{{count}} talent', { count: shortlistedCount })].join(' · ')}
                    </AppText>
                  </View>
                  <ArrowRight size={17} color="#FFF" />
                </LinearGradient>
              </ScalePressable>
            ) : null}
          </View>
        }
        renderItem={renderItem}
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
            <ListSkeleton count={4} height={96} />
          ) : list.error && !list.data ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <EmptyState
              title={t('No talent matches')}
              body={t('Try fewer filters or another search.')}
            />
          )
        }
      />
      <TalentFilterSheet
        visible={open}
        onClose={() => setOpen(false)}
        segment={segment}
        trackCodes={trackCodes}
        catalog={catalog.data}
        draft={draft}
        setDraft={setDraft}
        onApply={() => {
          setFilters(draft);
          setOpen(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  h1: {
    fontFamily: fonts.displayBold,
    fontSize: 27,
    letterSpacing: -0.5,
    color: colors.ink,
    marginTop: 2,
  },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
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
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.text, padding: 0 },
  filter: {
    width: 46,
    height: 46,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  chipText: { fontSize: 11.5, color: colors.textSecondary, fontFamily: fonts.medium },
  shortbarWrap: { borderRadius: radius.md + 2, overflow: 'hidden' },
  shortbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
  },
});
