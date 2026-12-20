import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { useMyApplications } from '@/api/talent';
import type { ApplicationStatus, MyApplication } from '@/api/types';
import { StepTracker } from '@/features/applications/components/StepTracker';
import { FileText } from '@/components/icons';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FadeInView,
  Header,
  ListSkeleton,
  NoteBox,
  Screen,
  Tag,
  statusLabel,
  statusTone,
  useTabBarPadding,
} from '@/components/ui';
import { Invitations } from '@/features/applications/components/Invitations';
import { rupees, shortDate } from '@/lib/format';
import { colors, fonts, radius, spacing, type StatusTone } from '@/theme';

const SUMMARY: { key: ApplicationStatus; label: string; tone: StatusTone }[] = [
  { key: 'APPLIED', label: 'Applied', tone: 'applied' },
  { key: 'SHORTLISTED', label: 'Shortlisted', tone: 'shortlisted' },
  { key: 'SELECTED', label: 'Selected', tone: 'selected' },
  { key: 'DECLINED', label: 'Declined', tone: 'declined' },
];

const ACTIVE: ApplicationStatus[] = ['APPLIED', 'SHORTLISTED'];

function ApplicationCard({ app }: { app: MyApplication }) {
  const { t } = useTranslation();
  const tone = colors.status[statusTone(app.status)];
  const casting = app.listing.type === 'CASTING';
  return (
    <Card onPress={() => router.push(`/application/${app.id}`)} style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText
            style={{ color: colors.textSecondary, fontSize: 12.5, fontFamily: fonts.medium }}>
            {casting ? t('Casting Call') : t('Brand Collab')}
          </AppText>
          <AppText style={styles.title} numberOfLines={3}>
            {app.listing.title}
          </AppText>
          <AppText style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>
            {t('{{company}} · Applied {{date}}', {
              company: app.listing.companyName,
              date: shortDate(app.createdAt),
            })}
          </AppText>
        </View>
        <View style={[styles.statusBox, { backgroundColor: tone.bg, borderColor: tone.border }]}>
          <AppText
            style={{ color: tone.text, fontFamily: fonts.semibold, fontSize: 11.5 }}
            align="center">
            {t(statusLabel(app.status))}
          </AppText>
        </View>
      </View>
      <StepTracker status={app.status} />
      <View style={styles.meta}>
        <View style={{ flex: 1 }}>
          <AppText style={styles.metaLabel}>{t('My quote')}</AppText>
          <AppText style={styles.metaValue}>{rupees(app.agreedPaise ?? app.quotePaise)}</AppText>
        </View>
        <View style={{ flex: 1 }}>
          {app.negotiation ? (
            <>
              <AppText style={styles.metaLabel}>{t('Negotiation')}</AppText>
              <Tag
                label={t(statusLabel(app.negotiation.status))}
                tone={statusTone(app.negotiation.status)}
                bordered
                size="xs"
                style={{ marginTop: 6 }}
              />
            </>
          ) : casting ? (
            <>
              <AppText style={styles.metaLabel}>{t('Audition')}</AppText>
              <AppText style={styles.metaValue}>
                {app.auditionStatus ? t(statusLabel(app.auditionStatus)) : t('Not added')}
              </AppText>
            </>
          ) : null}
        </View>
      </View>
      {app.negotiation && casting && app.auditionStatus ? (
        <View style={{ marginTop: 12 }}>
          <AppText style={styles.metaLabel}>{t('Audition')}</AppText>
          <AppText style={styles.metaValue}>{t(statusLabel(app.auditionStatus))}</AppText>
        </View>
      ) : null}
    </Card>
  );
}

function Section({ title, count }: { title: string; count: number }) {
  return (
    <View style={styles.sectionHead}>
      <AppText style={styles.section}>{title}</AppText>
      <View style={styles.count}>
        <AppText style={{ color: colors.primary, fontFamily: fonts.bold, fontSize: 12.5 }}>
          {count}
        </AppText>
      </View>
    </View>
  );
}

/** Figma frame 23: My Applications. */
export default function Applications() {
  const { t } = useTranslation();
  const tabPad = useTabBarPadding();
  const list = useMyApplications();
  const items = list.items;
  const active = items.filter((a) => ACTIVE.includes(a.status));
  const history = items.filter((a) => !ACTIVE.includes(a.status));

  return (
    <Screen>
      <Header title={t('My Applications')} back={false} />
      <FlashList
        data={[...active, ...history]}
        keyExtractor={(item) => item.id}
        getItemType={(_, index) => (index < active.length ? 'active' : 'history')}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.gutter,
          paddingBottom: tabPad,
          paddingTop: 8,
        }}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <ListSkeleton count={1} height={160} />
          ) : list.isFetchNextPageError ? (
            <Button label={t('Try again')} variant="ghost" onPress={list.loadMore} />
          ) : null
        }
        renderItem={({ item, index }) =>
          index < active.length ? (
            <FadeInView
              delay={Math.min(index * 55, 220)}
              distance={10}
              style={{ marginBottom: index + 1 < active.length ? 14 : 0 }}>
              <ApplicationCard app={item} />
            </FadeInView>
          ) : (
            <View style={{ marginBottom: index + 1 < items.length ? 14 : 0 }}>
              {index === active.length ? (
                <Section title={t('History')} count={history.length} />
              ) : null}
              <ApplicationCard app={item} />
            </View>
          )
        }
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => void list.refetch()}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <>
            <FadeInView distance={8}>
              <Card style={styles.summary} padded={false}>
                {SUMMARY.map((s, i) => (
                  <View key={s.key} style={[styles.sumItem, i > 0 && styles.sumBorder]}>
                    <View style={styles.sumTop}>
                      <View
                        style={[styles.sumDot, { backgroundColor: colors.status[s.tone].dot }]}
                      />
                      <AppText style={{ fontFamily: fonts.displayBold, fontSize: 18 }}>
                        {items.filter((a) => a.status === s.key).length}
                      </AppText>
                    </View>
                    <AppText
                      style={{
                        fontSize: 11,
                        color: colors.textSecondary,
                        fontFamily: fonts.medium,
                      }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}>
                      {t(s.label)}
                    </AppText>
                  </View>
                ))}
              </Card>
            </FadeInView>
            <NoteBox tone="beige" style={{ marginTop: 14 }}>
              <AppText style={{ color: colors.textSecondary, fontSize: 13.5 }}>
                {t('Status updates come in the app and by email.')}
              </AppText>
            </NoteBox>
            <Invitations />

            {items.length ? (
              <>
                <Section title={t('Active')} count={active.length} />
                {active.length === 0 ? (
                  <AppText style={{ color: colors.textSecondary }}>
                    {t('No active applications.')}
                  </AppText>
                ) : null}
              </>
            ) : null}
          </>
        }
        ListEmptyComponent={
          list.isPending ? (
            <View style={{ marginTop: 20 }}>
              <ListSkeleton count={2} height={200} />
            </View>
          ) : list.error && !list.data ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <EmptyState
              icon={FileText}
              title={t('No applications yet')}
              body={t('Apply to brand collabs and casting calls from Home. It is free.')}
              action={{ label: t('Find opportunities'), onPress: () => router.navigate('/home') }}
            />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: {
    flexDirection: 'row',
    paddingVertical: 15,
    paddingHorizontal: 4,
    borderRadius: radius.xl,
  },
  sumItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 4,
  },
  sumTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sumBorder: { borderLeftWidth: 1, borderLeftColor: colors.divider },
  sumDot: { width: 8, height: 8, borderRadius: 4 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 22,
    marginBottom: 12,
  },
  section: { fontFamily: fonts.displayBold, fontSize: 21, letterSpacing: -0.4, color: colors.ink },
  count: {
    backgroundColor: colors.primarySoft,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  title: {
    fontFamily: fonts.displaySemi,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.2,
    marginTop: 4,
  },
  statusBox: {
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  meta: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    marginTop: 14,
    paddingTop: 12,
  },
  metaLabel: { color: colors.textSecondary, fontSize: 12.5 },
  metaValue: { fontSize: 14.5, fontFamily: fonts.semibold, marginTop: 4 },
});
