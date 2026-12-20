import { FlashList } from '@shopify/flash-list';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { useMarkNotificationsRead, useNotifications } from '@/api/account';
import type { AppNotification } from '@/api/types';
import { useSession } from '@/auth/session';
import {
  Bell,
  IndianRupee,
  Megaphone,
  MessageSquareMore,
  ShieldAlert,
  ShieldCheck,
  UsersRound,
  WalletMinimal,
} from '@/components/icons';
import {
  AppText,
  EmptyState,
  ErrorState,
  FadeInView,
  Header,
  ListSkeleton,
  PulseDot,
  ScalePressable,
  Screen,
} from '@/components/ui';
import { routeForDeepLink } from '@/lib/deepLinks';
import { relativeStamp } from '@/lib/format';
import { colors, fonts, gradients, radius } from '@/theme';

type Action = 'applicants' | 'negotiation' | 'chat' | 'wallet' | 'none';

function actionOf(type: string): Action {
  if (type === 'negotiation.requested') return 'negotiation';
  if (type.startsWith('applicants.') || type.startsWith('application.')) return 'applicants';
  if (type.startsWith('chat.') || type.startsWith('agreed_terms.')) return 'chat';
  if (type.startsWith('credits.') || type.startsWith('invoice.') || type.startsWith('payment.'))
    return 'wallet';
  return 'none';
}

const ACTION: Partial<Record<Action, string>> = {
  applicants: 'Review applicants',
  negotiation: 'Review request',
  chat: 'Open chat',
  wallet: 'Open wallet',
};

const NEGATIVE_TYPES = new Set([
  'company.rejected',
  'company.rep_id_rejected',
  'kyc.rejected',
  'guardian.rejected',
  'listing.rejected',
  'listing.removed',
]);

function TypeIcon({ type, read }: { type: string; read: boolean }) {
  const action = actionOf(type);
  const negative = NEGATIVE_TYPES.has(type);
  const Icon =
    action === 'applicants'
      ? UsersRound
      : action === 'negotiation'
        ? IndianRupee
        : action === 'chat'
          ? MessageSquareMore
          : action === 'wallet'
            ? WalletMinimal
            : negative
              ? ShieldAlert
              : type.startsWith('listing.')
                ? Megaphone
                : /^(kyc|company|guardian)\./.test(type)
                  ? ShieldCheck
                  : Bell;
  return (
    <View
      style={[
        styles.icon,
        negative
          ? { backgroundColor: colors.status.declined.bg }
          : !read && { backgroundColor: colors.primarySoft },
      ]}>
      <Icon
        size={18}
        color={
          negative ? colors.status.declined.text : read ? colors.textSecondary : colors.primary
        }
      />
    </View>
  );
}

/** Company summary over the loaded unread notifications. */
function Summary({ items }: { items: AppNotification[] }) {
  const { t } = useTranslation();
  const unread = items.filter((n) => !n.read);
  const tiles = [
    {
      label: t('New applicants'),
      value: unread
        .filter((n) => n.type === 'applicants.new_digest')
        .reduce((sum, n) => sum + (Number(n.params.count) || 0), 0),
    },
    {
      label: t('Negotiation'),
      value: unread.filter((n) => n.type === 'negotiation.requested').length,
    },
    {
      label: t('Post updates'),
      value: unread.filter((n) => n.type.startsWith('listing.')).length,
    },
  ];
  return (
    <FadeInView distance={8} style={styles.heroWrap}>
      <LinearGradient
        colors={gradients.velvetCrimson}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}>
        <AppText variant="eyebrow" style={{ color: colors.spotlight }}>
          {t('Needs your attention')}
        </AppText>
        <AppText style={styles.heroTitle}>
          {unread.length === 1
            ? t('1 unread update')
            : t('{{count}} unread updates', { count: unread.length })}
        </AppText>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {tiles.map((tile) => (
            <View key={tile.label} style={styles.tile}>
              <AppText style={{ color: '#FFF', fontFamily: fonts.displayBold, fontSize: 20 }}>
                {tile.value}
              </AppText>
              <AppText style={{ color: colors.textOnDarkMuted, fontSize: 11.5 }}>
                {tile.label}
              </AppText>
            </View>
          ))}
        </View>
      </LinearGradient>
    </FadeInView>
  );
}

/** Notification centre: everything missed while the app was closed, with deep links. */
export default function Notifications() {
  const { t } = useTranslation();
  const list = useNotifications();
  const markRead = useMarkNotificationsRead();
  const accountType = useSession((s) => s.user?.accountType ?? null);
  const company = accountType === 'COMPANY';
  const unread = list.items.filter((n) => !n.read).length;

  const open = (n: AppNotification) => {
    if (!n.read) markRead.mutate({ ids: [n.id] });
    const target = routeForDeepLink(n.deepLink, accountType);
    if (target !== '/notifications') router.push(target);
  };

  return (
    <Screen>
      <Header
        title={t('Notifications')}
        right={
          unread ? (
            <Pressable
              onPress={() => markRead.mutate({ all: true })}
              hitSlop={8}
              accessibilityRole="button">
              <AppText style={{ color: colors.primary, fontFamily: fonts.semibold, fontSize: 13 }}>
                {t('Read all')}
              </AppText>
            </Pressable>
          ) : undefined
        }
      />
      <FlashList
        data={list.items}
        ListHeaderComponent={company && list.items.length ? <Summary items={list.items} /> : null}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        renderItem={({ item }) => (
          <ScalePressable
            onPress={() => open(item)}
            scaleTo={0.985}
            accessibilityRole="button"
            style={[styles.row, !item.read && styles.unread]}>
            <TypeIcon type={item.type} read={item.read} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <AppText
                  style={{
                    fontFamily: item.read ? fonts.medium : fonts.semibold,
                    fontSize: 15,
                    flex: 1,
                  }}>
                  {item.title}
                </AppText>
                {!item.read ? <PulseDot size={7} color={colors.primary} /> : null}
              </View>
              {item.body ? (
                <AppText variant="small" style={{ marginTop: 4 }}>
                  {item.body}
                </AppText>
              ) : null}
              <View style={styles.foot}>
                {company && ACTION[actionOf(item.type)] ? (
                  <AppText style={styles.action}>{t(ACTION[actionOf(item.type)] ?? '')}</AppText>
                ) : null}
                <AppText variant="caption">{relativeStamp(item.createdAt)}</AppText>
              </View>
            </View>
          </ScalePressable>
        )}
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
            <ListSkeleton count={4} height={84} />
          ) : list.error && !list.data ? (
            <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <EmptyState
              icon={Bell}
              title={t('You are all caught up')}
              body={t('Updates on applications, chats and verification show up here.')}
            />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unread: { borderColor: '#F3BCC7', backgroundColor: colors.primarySofter },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: colors.beigeSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 6 },
  action: { color: colors.primary, fontFamily: fonts.semibold, fontSize: 12.5 },
  heroWrap: { borderRadius: radius.xl, marginBottom: 14 },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: 17,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  heroTitle: { color: '#F7F3EF', fontFamily: fonts.displayBold, fontSize: 20, marginTop: 6 },
  tile: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    borderRadius: radius.md,
    padding: 11,
  },
});
