import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { catalogLookups, useCatalog, type CatalogLookups } from '@/api/account';
import {
  useApplicants,
  useCompany,
  type CompanyDashboard,
  useCompanyDashboard,
  useCompanyVerification,
  useMyListings,
  useOwnListing,
  useTalentSearch,
} from '@/api/company';
import type { ListingSummary, ListingType } from '@/api/types';
import { CompanyTopBar } from '@/components/layout/CompanyTopBar';
import { ArrowRight, BadgeCheck, Bookmark, Plus } from '@/components/icons';
import { ApprovalCard } from '@/components/common/ApprovalCard';
import {
  AppText,
  EmptyState,
  FadeInView,
  IconButton,
  PulseDot,
  RemoteAvatar,
  ScalePressable,
  Screen,
  ScrollBody,
  Segmented,
  Skeleton,
  useTabBarPadding,
} from '@/components/ui';
import { ShortlistSheet } from '@/features/company/components/ShortlistSheet';
import { cityNames, moneyOf } from '@/lib/listingPresent';
import { compactCount, daysLeft, greeting, rupees } from '@/lib/format';
import { colors, fonts, gradients, radius, useScale } from '@/theme';

function Count({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.count}>
      <AppText style={{ color: '#FFF', fontFamily: fonts.displayBold, fontSize: 21 }}>
        {value}
      </AppText>
      <AppText
        style={{ color: colors.textOnDarkMuted, fontSize: 11.5, marginTop: 2 }}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}>
        {label}
      </AppText>
    </View>
  );
}

function closesIn(applyBy: string, t: TFunction) {
  const days = daysLeft(applyBy);
  if (days < 0) return t('Closed for applications');
  if (days === 0) return t('Closes today');
  return days === 1 ? t('Closes in 1 day') : t('Closes in {{count}} days', { count: days });
}

function LiveCampaign({
  listing,
  lookups,
  pipeline,
}: {
  listing: ListingSummary;
  lookups: CatalogLookups;
  pipeline: CompanyDashboard['liveListing'] | undefined;
}) {
  const { t } = useTranslation();
  const detail = useOwnListing(listing.id).data;
  const line = detail
    ? [
        detail.categoryCodes.map(lookups.category)[0],
        cityNames(detail, lookups),
        moneyOf(detail).full,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';
  const applies = pipeline?.id === listing.id ? pipeline : null;
  const applicants = useApplicants(listing.id, {}, { enabled: !applies });
  const counts = applicants.firstPage?.counts;
  return (
    <FadeInView distance={8} style={styles.liveWrap}>
      <LinearGradient
        colors={gradients.velvetCrimson}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.live}>
        <View style={styles.liveRing} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <PulseDot size={7} color={colors.spotlight} />
          <AppText variant="eyebrow" style={{ color: colors.spotlight }}>
            {t('Live campaign')}
          </AppText>
        </View>
        <AppText style={styles.liveTitle} numberOfLines={2}>
          {listing.title}
        </AppText>
        {line ? (
          <AppText style={{ color: colors.textOnDarkMuted, fontSize: 12.5, marginTop: 6 }}>
            {line}
          </AppText>
        ) : null}
        {listing.applyBy ? (
          <AppText style={{ color: colors.textOnDarkMuted, fontSize: 12.5, marginTop: 4 }}>
            {closesIn(listing.applyBy, t)}
          </AppText>
        ) : null}
        <View style={styles.counts}>
          <Count
            value={applies?.applied ?? counts?.APPLIED ?? listing.applicationsCount}
            label={t('Applied')}
          />
          <Count
            value={applies?.reviewed ?? applicants.firstPage?.reviewed ?? 0}
            label={t('Reviewed')}
          />
          <Count
            value={applies?.shortlisted ?? counts?.SHORTLISTED ?? 0}
            label={t('Shortlisted')}
          />
          <Count value={applies?.selected ?? counts?.SELECTED ?? 0} label={t('Selected')} />
        </View>
        <ScalePressable
          accessibilityRole="button"
          scaleTo={0.97}
          onPress={() => router.push(`/company/listing/${listing.id}/applicants`)}
          style={styles.reviewWrap}>
          <LinearGradient
            colors={gradients.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.review}>
            <AppText style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: 14.5 }}>
              {t('Review applicants')}
            </AppText>
            <ArrowRight size={16} color="#FFF" strokeWidth={2.2} />
          </LinearGradient>
        </ScalePressable>
      </LinearGradient>
    </FadeInView>
  );
}

/** Figma company home: greeting, collab/casting switch, live campaign, recommended talent, quick actions. */
export default function Dashboard() {
  const { t } = useTranslation();
  const s = useScale();
  const tabPad = useTabBarPadding();
  const company = useCompany();
  const verification = useCompanyVerification();
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const listings = useMyListings();
  const dashboard = useCompanyDashboard();
  const talent = useTalentSearch({ sort: 'relevance' });
  const [type, setType] = useState<ListingType>('COLLAB');
  const [saving, setSaving] = useState<string | null>(null);
  const live = listings.items.find((l) => l.status === 'LIVE' && l.type === type);
  const firstName = (company.data?.representativeName ?? '').split(' ')[0];

  const refresh = () => {
    void company.refetch();
    void verification.refetch();
    void listings.refetch();
    void dashboard.refetch();
    void talent.refetch();
  };

  return (
    <Screen>
      <CompanyTopBar search />
      <ScrollBody
        contentContainerStyle={{ paddingBottom: tabPad, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={listings.isRefetching}
            onRefresh={refresh}
            tintColor={colors.primary}
          />
        }>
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

        <ApprovalCard
          kind="company"
          status={verification.data?.status ?? company.data?.verificationStatus}
          reason={verification.data?.latest?.reason}
        />

        {dashboard.data ? (
          <View style={styles.metricStrip}>
            <AppText variant="small" style={{ color: colors.textSecondary }}>
              {t('{{count}} opportunity views in the last 7 days', {
                count: dashboard.data.views7d,
              })}{' '}
              · {t('{{count}} new applicants', { count: dashboard.data.newApplicants })}
            </AppText>
          </View>
        ) : null}
        <Segmented
          value={type}
          onChange={setType}
          options={[
            { value: 'COLLAB', label: t('Brand collabs') },
            { value: 'CASTING', label: t('Casting calls') },
          ]}
        />

        {listings.isPending ? (
          <Skeleton height={230} radius={radius.xl} />
        ) : live ? (
          <LiveCampaign listing={live} lookups={lookups} pipeline={dashboard.data?.liveListing} />
        ) : (
          <EmptyState
            title={type === 'CASTING' ? t('No live casting calls') : t('No live brand collabs')}
            body={t('Post an opportunity to start receiving applications.')}
          />
        )}

        <View>
          <View style={styles.head}>
            <View>
              <AppText variant="eyebrow">{t('Curated for you')}</AppText>
              <AppText style={styles.h2}>{t('Recommended talent')}</AppText>
            </View>
            <Pressable accessibilityRole="link" onPress={() => router.navigate('/company/talent')}>
              <AppText style={{ color: colors.primary, fontFamily: fonts.semibold }}>
                {t('See all')}
              </AppText>
            </Pressable>
          </View>
          {talent.isPending ? (
            <Skeleton height={250} radius={radius.xl} style={{ marginTop: 14 }} />
          ) : (
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              data={talent.items.slice(0, 8)}
              keyExtractor={(x) => x.id}
              contentContainerStyle={{ gap: 12, paddingTop: 14, paddingBottom: 4 }}
              renderItem={({ item }) => (
                <ScalePressable
                  accessibilityRole="button"
                  scaleTo={0.97}
                  onPress={() => router.push(`/company/talent/${item.id}`)}
                  style={styles.talent}>
                  <RemoteAvatar
                    media={item.profilePhoto}
                    name={item.displayName}
                    size={148}
                    rounded={0}
                  />
                  <IconButton
                    label={t('Save {{name}} to a shortlist', {
                      name: item.stageName || item.displayName,
                    })}
                    onPress={() => setSaving(item.id)}
                    style={styles.bookmark}>
                    <Bookmark size={16} color={colors.primary} />
                  </IconButton>
                  <View style={{ padding: 10, gap: 3 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <AppText
                        style={{ fontFamily: fonts.displaySemi, fontSize: 15, flexShrink: 1 }}
                        numberOfLines={1}>
                        {item.stageName || item.displayName}
                      </AppText>
                      {item.kycVerified ? (
                        <BadgeCheck size={14} color={colors.status.selected.text} />
                      ) : null}
                    </View>
                    <AppText variant="caption" numberOfLines={1}>
                      {[
                        item.categoryCodes.map(lookups.category).slice(0, 2).join(' · '),
                        lookups.city(item.cityId),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </AppText>
                    {item.matchPercent != null ? (
                      <AppText
                        variant="caption"
                        style={{ color: colors.primary, fontFamily: fonts.semibold }}>
                        {t('{{percent}}% match', { percent: item.matchPercent })}
                      </AppText>
                    ) : null}
                    <View style={styles.stat}>
                      <AppText
                        style={{ color: '#FFF', fontSize: 10.5, fontFamily: fonts.medium }}
                        numberOfLines={1}>
                        {[
                          item.followersTotal
                            ? t('{{count}} followers', { count: compactCount(item.followersTotal) })
                            : null,
                          item.dayRatePaise
                            ? t('{{amount}} / day', { amount: rupees(item.dayRatePaise) })
                            : item.minRatePaise
                              ? t('from {{amount}}', { amount: rupees(item.minRatePaise) })
                              : null,
                        ]
                          .filter(Boolean)
                          .join('   ')}
                      </AppText>
                    </View>
                  </View>
                </ScalePressable>
              )}
              ListEmptyComponent={<AppText variant="small">{t('No talent matches')}</AppText>}
            />
          )}
        </View>

        <View>
          <AppText variant="eyebrow">{t('Workspace')}</AppText>
          <AppText style={styles.h2}>{t('Quick actions')}</AppText>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
            <ScalePressable
              accessibilityRole="button"
              scaleTo={0.97}
              onPress={() => router.push('/company/listing/new')}
              style={styles.action}>
              <View style={styles.actionIcon}>
                <Plus size={20} color={colors.primary} />
              </View>
              <AppText style={styles.actionText}>{t('Post opportunity')}</AppText>
            </ScalePressable>
            <ScalePressable
              accessibilityRole="button"
              scaleTo={0.97}
              onPress={() => router.push('/company/shortlists')}
              style={styles.action}>
              <View style={[styles.actionIcon, { backgroundColor: colors.spotlightSoft }]}>
                <Bookmark size={20} color={colors.spotlightInk} />
              </View>
              <AppText style={styles.actionText}>{t('Shortlists')}</AppText>
            </ScalePressable>
          </View>
        </View>
      </ScrollBody>
      {saving ? <ShortlistSheet talentId={saving} visible onClose={() => setSaving(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  h: { fontFamily: fonts.displayBold, letterSpacing: -0.6, color: colors.ink },
  h2: {
    fontFamily: fonts.displayBold,
    fontSize: 20,
    letterSpacing: -0.4,
    color: colors.ink,
    marginTop: 2,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  metricStrip: {
    backgroundColor: colors.beigeSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  liveWrap: { borderRadius: radius.xl },
  live: {
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: 17,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  liveRing: {
    position: 'absolute',
    right: -40,
    top: -48,
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 20,
    borderColor: 'rgba(215,38,61,0.16)',
  },
  liveTitle: {
    color: '#F7F3EF',
    fontFamily: fonts.displayBold,
    fontSize: 20,
    lineHeight: 25,
    marginTop: 8,
  },
  counts: { flexDirection: 'row', gap: 6, marginTop: 14 },
  count: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.sm + 2,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  reviewWrap: { marginTop: 14, borderRadius: radius.md, overflow: 'hidden' },
  review: {
    height: 46,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.24)',
  },
  talent: {
    width: 162,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  bookmark: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderWidth: 1,
    borderColor: colors.border,
  },
  stat: {
    backgroundColor: colors.ink,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 6,
    alignItems: 'center',
  },
  action: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 15,
    gap: 10,
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
});
