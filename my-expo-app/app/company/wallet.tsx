import { FlashList } from '@shopify/flash-list';
import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { useBillingCatalog, useCurrentSubscription, useLedger, useWallet } from '@/api/company';
import type { LedgerReason } from '@/api/types';
import { Check } from '@/components/icons';
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  FadeInView,
  Header,
  ListSkeleton,
  ScalePressable,
  Screen,
  Tag,
} from '@/components/ui';
import { longDate, rupees } from '@/lib/format';
import { openWebPage } from '@/lib/links';
import { colors, fonts, gradients, radius, spacing } from '@/theme';

const REASON: Record<LedgerReason, string> = {
  SIGNUP_GRANT: 'Sign-up credits',
  PURCHASE: 'Credit purchase',
  PLAN_GRANT: 'Plan credits',
  UNLOCK: 'Chat unlock',
  NO_REPLY_REFUND: 'No reply refund',
  ADMIN_GRANT: 'Adjustment by True Casting',
  ADMIN_DEBIT: 'Adjustment by True Casting',
  EXPIRY: 'Credits expired',
  CHARGEBACK: 'Payment reversed',
};

/** Figma "Credits": balance, credit packs, monthly plans and history. Buying opens the website. */
export default function Wallet() {
  const { t } = useTranslation();
  const wallet = useWallet();
  const ledger = useLedger();
  const catalog = useBillingCatalog();
  const current = useCurrentSubscription();
  const subscription = current.data?.subscription;
  const packs = catalog.data?.creditPacks ?? [];
  const plans = (catalog.data?.plans ?? []).filter((p) => p.interval === 'MONTH');

  return (
    <Screen>
      <Header />
      <FlashList
        data={ledger.items}
        keyExtractor={(entry) => entry.id}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing.gutter, paddingBottom: 60 }}
        onEndReached={ledger.loadMore}
        ListFooterComponent={
          ledger.hasNextPage ? (
            <Button
              label={t('Load more')}
              variant="ghost"
              size="sm"
              loading={ledger.isFetchingNextPage}
              onPress={ledger.loadMore}
            />
          ) : null
        }
        renderItem={({ item: entry, index }) => (
          <View
            style={[
              styles.history,
              styles.row,
              index === 0 && styles.historyStart,
              index === ledger.items.length - 1 && styles.historyEnd,
            ]}>
            <View style={{ flex: 1 }}>
              <AppText style={{ fontFamily: fonts.semibold }}>{t(REASON[entry.reason])}</AppText>
              <AppText variant="caption">
                {[
                  entry.subject?.talentName,
                  entry.subject?.listingTitle,
                  entry.subject?.description,
                  entry.subject?.amountPaise != null ? rupees(entry.subject.amountPaise) : null,
                  longDate(entry.createdAt),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
            <AppText
              style={{
                fontFamily: fonts.bold,
                color: entry.delta > 0 ? colors.status.selected.text : colors.text,
              }}>
              {entry.delta > 0
                ? t('+{{count}} credits', { count: entry.delta })
                : t('{{count}} credits', { count: entry.delta })}
            </AppText>
          </View>
        )}
        refreshControl={
          <RefreshControl
            refreshing={wallet.isRefetching}
            onRefresh={() => {
              void wallet.refetch();
              void ledger.refetch();
              void catalog.refetch();
              void current.refetch();
            }}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 22, paddingBottom: 12 }}>
            <FadeInView distance={8}>
              <AppText variant="eyebrow">{t('Wallet')}</AppText>
              <AppText style={styles.h1}>{t('Credits')}</AppText>
            </FadeInView>

            <FadeInView delay={60} distance={10} style={styles.balanceWrap}>
              <LinearGradient
                colors={gradients.primary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.balance}>
                <View style={styles.ring} />
                <AppText style={styles.balanceEyebrow}>{t('AVAILABLE BALANCE')}</AppText>
                <View
                  style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                  <AppText style={styles.amount}>{wallet.data?.balance ?? '—'}</AppText>
                  <AppText
                    style={{
                      color: 'rgba(255,255,255,0.9)',
                      fontSize: 18,
                      fontFamily: fonts.medium,
                    }}>
                    {t('credits')}
                  </AppText>
                </View>
                <AppText style={{ color: 'rgba(255,255,255,0.84)', fontSize: 12.5, marginTop: 10 }}>
                  {t(
                    'Applicants use {{applicant}} credit. Direct outreach uses {{low}}–{{high}} credits.',
                    {
                      applicant: catalog.data?.unlockCost ?? 1,
                      low: catalog.data?.outreachCostLow ?? 2,
                      high: catalog.data?.outreachCostHigh ?? 3,
                    }
                  )}
                </AppText>
              </LinearGradient>
            </FadeInView>

            <View style={styles.plan}>
              <AppText variant="eyebrow">{t('Current plan')}</AppText>
              {current.isLoading ? (
                <ListSkeleton count={1} height={42} />
              ) : current.error ? (
                <ErrorState error={current.error} onRetry={() => void current.refetch()} />
              ) : (
                <>
                  <AppText variant="title">
                    {subscription?.plan.label ?? t('Pay as you go')}
                  </AppText>
                  {subscription?.currentPeriodEnd ? (
                    <AppText variant="small">
                      {t('Current period ends {{date}}', {
                        date: longDate(subscription.currentPeriodEnd),
                      })}
                    </AppText>
                  ) : null}
                </>
              )}
            </View>
            {packs.length > 0 ? (
              <View style={{ gap: 12 }}>
                <View>
                  <AppText variant="eyebrow">{t('Pay as you go')}</AppText>
                  <AppText style={styles.h2}>{t('Credit packs')}</AppText>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {packs.map((pack) => (
                    <ScalePressable
                      key={pack.id}
                      scaleTo={0.96}
                      accessibilityRole="button"
                      accessibilityLabel={t('Buy {{count}} credits for {{amount}}', {
                        count: pack.credits,
                        amount: rupees(pack.pricePaise),
                      })}
                      onPress={() => void openWebPage('company/wallet/buy')}
                      style={[styles.pack, pack.isPopular && styles.packPopular]}>
                      {pack.isPopular ? (
                        <Tag
                          label={t('Popular')}
                          tone="spotlight"
                          size="xs"
                          style={{ marginBottom: 4 }}
                        />
                      ) : null}
                      <AppText style={styles.packCredits}>{pack.credits}</AppText>
                      <AppText style={styles.packLabel}>{t('credits')}</AppText>
                      <AppText style={styles.packPrice}>{rupees(pack.pricePaise)}</AppText>
                      <AppText style={styles.packPer}>
                        {t('{{amount}} / credit', {
                          amount: rupees(Math.round(pack.pricePaise / pack.credits)),
                        })}
                      </AppText>
                    </ScalePressable>
                  ))}
                </View>
              </View>
            ) : null}

            {plans.length > 0 ? (
              <View style={{ gap: 12 }}>
                <View>
                  <AppText variant="eyebrow">{t('Monthly')}</AppText>
                  <AppText style={styles.h2}>{t('Plans')}</AppText>
                </View>
                {plans.map((plan, i) => {
                  const dark = i % 2 === 1;
                  const ink = dark ? '#FFF' : colors.ink;
                  return (
                    <View
                      key={plan.id}
                      style={[
                        styles.plan,
                        dark && { backgroundColor: colors.ink, borderColor: '#2C2636' },
                      ]}>
                      <AppText
                        variant="eyebrow"
                        style={dark ? { color: colors.spotlight } : undefined}>
                        {plan.label.toUpperCase()}
                      </AppText>
                      <AppText style={[styles.planPrice, { color: ink }]}>
                        {rupees(plan.pricePaise)}
                        <AppText
                          style={{ fontSize: 14, color: dark ? '#B5B5BC' : colors.textSecondary }}>
                          {t('/month')}
                        </AppText>
                      </AppText>
                      {[
                        ...(typeof plan.perks?.features === 'string'
                          ? plan.perks.features.split('\n')
                          : []),
                        plan.featuredListingsPerPeriod > 0
                          ? t('{{count}} featured slots', { count: plan.featuredListingsPerPeriod })
                          : null,
                        plan.creditsPerPeriod > 0
                          ? t('{{count}} included bonus credits', { count: plan.creditsPerPeriod })
                          : null,
                      ]
                        .filter((line): line is string => Boolean(line?.trim()))
                        .map((line) => (
                          <View key={line} style={styles.perk}>
                            <Check size={14} color={colors.primary} />
                            <AppText style={{ color: ink, fontSize: 13 }}>{line}</AppText>
                          </View>
                        ))}
                      <Button
                        label={t('Choose {{name}}', { name: plan.label })}
                        variant={dark ? 'primary' : 'outline'}
                        onPress={() => void openWebPage('company/wallet/buy')}
                        style={{ marginTop: 14 }}
                      />
                    </View>
                  );
                })}
              </View>
            ) : null}

            <View>
              <AppText variant="eyebrow">{t('Activity')}</AppText>
              <AppText style={styles.h2}>{t('History')}</AppText>
            </View>
          </View>
        }
        ListEmptyComponent={
          ledger.isPending ? (
            <ListSkeleton count={3} height={64} />
          ) : ledger.error && !ledger.data ? (
            <ErrorState error={ledger.error} onRetry={() => void ledger.refetch()} />
          ) : (
            <EmptyState title={t('No activity yet')} />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  h1: { fontFamily: fonts.displayBold, fontSize: 27, letterSpacing: -0.5, color: colors.ink },
  h2: { fontFamily: fonts.displayBold, fontSize: 20, letterSpacing: -0.4, color: colors.ink },
  balanceWrap: { borderRadius: radius.xl },
  balance: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: 20,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.25)',
  },
  ring: {
    position: 'absolute',
    right: -40,
    top: -50,
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 22,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  balanceEyebrow: { color: '#FFF', fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 1.4 },
  amount: { color: '#FFF', fontFamily: fonts.displayBold, fontSize: 44 },
  pack: {
    flex: 1,
    minWidth: 100,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 14,
  },
  packPopular: {
    borderColor: colors.spotlight,
    backgroundColor: '#FFFDF8',
  },
  packCredits: { fontFamily: fonts.displayBold, fontSize: 24, color: colors.ink },
  packLabel: { color: colors.textSecondary, fontSize: 12 },
  packPrice: { fontFamily: fonts.bold, fontSize: 14.5, marginTop: 6, color: colors.ink },
  packPer: { color: colors.primary, fontSize: 11, marginTop: 2, fontFamily: fonts.medium },
  plan: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 6,
  },
  planPrice: { fontFamily: fonts.displayBold, fontSize: 24, marginVertical: 2 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  history: {
    backgroundColor: colors.surface,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopWidth: 1,
    borderColor: colors.border,
    borderTopColor: colors.divider,
  },
  historyStart: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopColor: colors.border,
  },
  historyEnd: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    borderBottomWidth: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
});
