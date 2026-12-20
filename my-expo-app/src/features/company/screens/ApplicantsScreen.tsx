import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { BadgeCheck, Search, SlidersHorizontal, UsersRound, Video } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { catalogLookups, type CatalogLookups, useCatalog } from '@/api/account';
import {
  type ApplicantFilters,
  useApplicants,
  useApplicationDecision,
  useDeclineApplication,
} from '@/api/company';
import type { Applicant, ApplicationStatus } from '@/api/types';
import {
  AppText,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Header,
  IconButton,
  ListSkeleton,
  RemoteAvatar,
  Screen,
  SelectChip,
  StatusBadge,
  Tag,
} from '@/components/ui';
import { AGE, type Bucket, FOLLOWERS, RATE } from '@/features/company/utils/filterBuckets';
import { compactCount, rupees, shortDate } from '@/lib/format';
import { useDebounced } from '@/hooks/useDebounced';
import { colors, fonts, radius } from '@/theme';

const TABS: { value: ApplicationStatus | undefined; label: string }[] = [
  { value: undefined, label: 'All' },
  { value: 'APPLIED', label: 'Applied' },
  { value: 'SHORTLISTED', label: 'Shortlisted' },
  { value: 'SELECTED', label: 'Selected' },
  { value: 'DECLINED', label: 'Declined' },
];

function ApplicantCard({
  applicant: item,
  lookups,
}: {
  applicant: Applicant;
  lookups: CatalogLookups;
}) {
  const { t } = useTranslation();
  const shortlist = useApplicationDecision(item.id, 'shortlist');
  const decline = useDeclineApplication(item.id);
  const busy = shortlist.isPending || decline.isPending;
  const canDecline = item.status === 'APPLIED' || item.status === 'SHORTLISTED';
  const confirmDecline = () =>
    Alert.alert(
      t('Decline this application?'),
      t('{{name}} will be told that this application was not taken forward.', {
        name: item.talent.displayName,
      }),
      [
        { text: t('Cancel'), style: 'cancel' },
        { text: t('Decline'), style: 'destructive', onPress: () => decline.mutate(undefined) },
      ]
    );

  return (
    <Card onPress={() => router.push(`/company/application/${item.id}`)} style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <RemoteAvatar
          media={item.talent.profilePhoto}
          name={item.talent.displayName}
          size={56}
          rounded={18}
        />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AppText
              style={{ fontFamily: fonts.semibold, fontSize: 16, flexShrink: 1 }}
              numberOfLines={1}>
              {item.talent.stageName || item.talent.displayName}
            </AppText>
            {item.talent.kycVerified ? (
              <BadgeCheck size={16} color={colors.status.selected.text} />
            ) : null}
          </View>
          <AppText variant="small">
            {[
              item.quotePaise ? t('Quote {{amount}}', { amount: rupees(item.quotePaise) }) : null,
              item.talent.followersTotal
                ? t('{{count}} followers', { count: compactCount(item.talent.followersTotal) })
                : null,
              item.talent.engagementRate != null
                ? t('{{rate}}% engagement', { rate: item.talent.engagementRate })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
          <AppText variant="small">
            {[
              lookups.city(item.talent.cityId),
              ...item.talent.categoryCodes.slice(0, 3).map(lookups.category),
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <StatusBadge status={item.status} size="xs" />
            {item.matchPercent != null ? (
              <Tag size="xs" label={t('{{percent}}% match', { percent: item.matchPercent })} />
            ) : null}
            {item.hasAudition ? (
              <>
                <Video size={15} color={colors.textSecondary} />
                <AppText variant="caption">{t('Audition submitted')}</AppText>
              </>
            ) : null}
            <AppText variant="caption">{shortDate(item.createdAt)}</AppText>
          </View>
        </View>
      </View>
      {item.pendingNegotiationPaise != null ? (
        <Tag
          label={t('Negotiation request {{amount}}', {
            amount: rupees(item.pendingNegotiationPaise),
          })}
          tone="pending"
        />
      ) : null}
      {canDecline ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button
            label={t('Decline')}
            variant="outline"
            size="sm"
            style={{ flex: 1 }}
            loading={decline.isPending}
            disabled={busy}
            onPress={confirmDecline}
          />
          {item.status === 'APPLIED' ? (
            <Button
              label={t('Shortlist')}
              size="sm"
              style={{ flex: 1 }}
              loading={shortlist.isPending}
              disabled={busy}
              onPress={() => shortlist.mutate()}
            />
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

/** Applicants per listing with status counts and search (§6.3). */
export default function Applicants() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const [status, setStatus] = useState<ApplicationStatus | undefined>(undefined);
  const [query, setQuery] = useState('');
  const catalog = useCatalog();
  const lookups = catalogLookups(catalog.data);
  const [filters, setFilters] = useState<ApplicantFilters>({});
  const [draft, setDraft] = useState<ApplicantFilters>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const q = useDebounced(query.trim());
  const list = useApplicants(id ?? '', { ...filters, status, q: q.length >= 2 ? q : undefined });
  const counts = list.firstPage?.counts;
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : undefined;
  const active = [
    filters.verified,
    filters.city,
    filters.languages,
    filters.gender,
    filters.ageMin ?? filters.ageMax,
    filters.followersMin ?? filters.followersMax,
    filters.rateMin ?? filters.rateMax,
  ].filter(Boolean).length;
  const languages = draft.languages?.split(',') ?? [];
  const buckets = (
    items: Bucket[],
    min: 'ageMin' | 'followersMin' | 'rateMin',
    max: 'ageMax' | 'followersMax' | 'rateMax'
  ) =>
    items.map((item) => {
      const selected = draft[min] === item.min && draft[max] === item.max;
      return (
        <SelectChip
          key={item.label}
          label={t(item.label)}
          size="sm"
          selected={selected}
          onPress={() =>
            setDraft({
              ...draft,
              [min]: selected ? undefined : item.min,
              [max]: selected ? undefined : item.max,
            })
          }
        />
      );
    });

  return (
    <Screen>
      <Header
        title={t('Applicants')}
        right={
          <IconButton
            label={active ? t('Filter, {{count}} active', { count: active }) : t('Filter')}
            onPress={() => {
              setDraft(filters);
              setFilterOpen(true);
            }}>
            <SlidersHorizontal size={20} color={colors.text} />
          </IconButton>
        }
      />
      <View style={{ paddingHorizontal: 20, gap: 10 }}>
        <View style={styles.search}>
          <Search size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('Search by name')}
            placeholderTextColor={colors.textPlaceholder}
            style={styles.searchInput}
            accessibilityLabel={t('Search applicants')}
          />
        </View>
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 10 }}>
          {TABS.map((tab) => {
            const count = tab.value ? counts?.[tab.value] : total;
            return (
              <SelectChip
                key={tab.label}
                size="sm"
                label={count !== undefined ? `${t(tab.label)} ${count}` : t(tab.label)}
                selected={status === tab.value}
                onPress={() => setStatus(tab.value)}
              />
            );
          })}
        </ScrollView>
      </View>
      <FlashList
        data={list.items}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        renderItem={({ item }) => <ApplicantCard applicant={item} lookups={lookups} />}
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
            <ListSkeleton count={4} height={92} />
          ) : list.error && !list.data ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <EmptyState
              icon={UsersRound}
              title={t('No applicants here yet')}
              body={
                active || q
                  ? t('Try fewer filters or another search.')
                  : t('Applications appear as talent apply to this listing.')
              }
            />
          )
        }
      />
      <BottomSheet
        visible={filterOpen}
        title={t('Filter applicants')}
        onClose={() => setFilterOpen(false)}
        footer={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              style={{ flex: 1 }}
              label={t('Clear all')}
              variant="outline"
              onPress={() => setDraft({})}
            />
            <Button
              style={{ flex: 1 }}
              label={t('Apply filters')}
              onPress={() => {
                setFilters(draft);
                setFilterOpen(false);
              }}
            />
          </View>
        }>
        <FilterGroup title={t('Verification')}>
          <SelectChip
            label={t('Verified only')}
            selected={draft.verified === 'true'}
            onPress={() => setDraft({ ...draft, verified: draft.verified ? undefined : 'true' })}
          />
        </FilterGroup>
        <FilterGroup title={t('City')}>
          {(catalog.data?.cities ?? []).map((city) => (
            <SelectChip
              key={city.id}
              size="sm"
              label={city.label}
              selected={draft.city === city.id}
              onPress={() =>
                setDraft({ ...draft, city: draft.city === city.id ? undefined : city.id })
              }
            />
          ))}
        </FilterGroup>
        <FilterGroup title={t('Language')}>
          {(catalog.data?.languages ?? []).map((language) => (
            <SelectChip
              key={language.code}
              size="sm"
              label={language.label}
              selected={languages.includes(language.code)}
              onPress={() =>
                setDraft({
                  ...draft,
                  languages:
                    (languages.includes(language.code)
                      ? languages.filter((code) => code !== language.code)
                      : [...languages, language.code]
                    ).join(',') || undefined,
                })
              }
            />
          ))}
        </FilterGroup>
        <FilterGroup title={t('Followers')}>
          {buckets(FOLLOWERS, 'followersMin', 'followersMax')}
        </FilterGroup>
        <FilterGroup title={t('Age')}>{buckets(AGE, 'ageMin', 'ageMax')}</FilterGroup>
        <FilterGroup title={t('Gender')}>
          {(['FEMALE', 'MALE', 'OTHER'] as const).map((gender) => (
            <SelectChip
              key={gender}
              size="sm"
              label={t(gender === 'FEMALE' ? 'Woman' : gender === 'MALE' ? 'Man' : 'Other')}
              selected={draft.gender === gender}
              onPress={() =>
                setDraft({ ...draft, gender: draft.gender === gender ? undefined : gender })
              }
            />
          ))}
        </FilterGroup>
        <FilterGroup title={t('Rate')}>{buckets(RATE, 'rateMin', 'rateMax')}</FilterGroup>
      </BottomSheet>
    </Screen>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8, marginBottom: 16 }}>
      <AppText variant="label">{title}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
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
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.text,
    padding: 0,
  },
});
