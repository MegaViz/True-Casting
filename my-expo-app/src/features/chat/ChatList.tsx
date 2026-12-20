import { FlashList } from '@shopify/flash-list';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { type ChatLead, useChatLeads, useThreads } from '@/api/chat';
import { useBillingCatalog } from '@/api/company';
import { useMyApplications } from '@/api/talent';
import type { ChatThread, MyApplication, Negotiation } from '@/api/types';
import { CompanyTopBar } from '@/components/layout/CompanyTopBar';
import { Check, MessageSquareMore, Search, X } from '@/components/icons';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FadeInView,
  Header,
  IconButton,
  ListSkeleton,
  NoteBox,
  PulseDot,
  RemoteAvatar,
  ScalePressable,
  Screen,
  Tag,
  statusLabel,
  useTabBarPadding,
} from '@/components/ui';
import { UnlockSheet } from '@/components/common/UnlockChat';
import { dateRange, relativeStamp, rupees } from '@/lib/format';
import { colors, fonts, gradients, radius, spacing } from '@/theme';

const NEGOTIATION: Record<Negotiation['status'], string> = {
  PENDING: 'Negotiation pending',
  ACCEPTED: 'Negotiation accepted',
  DECLINED: 'Negotiation declined',
};

/** Where the application behind a conversation stands (talent side). */
function applicationTags(application: MyApplication, t: TFunction) {
  const declined = application.status === 'DECLINED' || application.status === 'WITHDRAWN';
  const tags: { label: string; tone: ChipTone }[] = [
    { label: t(statusLabel(application.status)), tone: declined ? 'declined' : 'selected' },
  ];
  if (application.quotePaise)
    tags.push({
      label: t('{{amount}} quote', { amount: rupees(application.quotePaise) }),
      tone: 'neutral',
    });
  if (application.negotiation)
    tags.push({
      label: t(NEGOTIATION[application.negotiation.status]),
      tone: application.negotiation.status === 'DECLINED' ? 'declined' : 'pending',
    });
  if (application.auditionStatus === 'VIEWED')
    tags.push({ label: t('Audition viewed'), tone: 'neutral' });
  const { shootStart, shootEnd } = application.listing;
  if (shootStart || shootEnd)
    tags.push({
      label: t('Shoot {{dates}}', { dates: dateRange(shootStart, shootEnd) }),
      tone: 'neutral',
    });
  return tags;
}

type ChipTone = 'neutral' | 'selected' | 'pending' | 'declined';

function ThreadRow({
  thread,
  first,
  application,
}: {
  thread: ChatThread;
  first: boolean;
  application?: MyApplication;
}) {
  const { t } = useTranslation();
  const company = thread.role === 'COMPANY';
  const name = company ? thread.talent.displayName : thread.company.name;
  const tags = application ? applicationTags(application, t) : [];
  if (thread.status === 'CLOSED') tags.push({ label: t('Closed'), tone: 'neutral' });
  if (thread.status === 'BLOCKED') tags.push({ label: t('Blocked'), tone: 'declined' });
  if (thread.contactsRevealed) tags.push({ label: t('Contacts shared'), tone: 'selected' });
  if (company && thread.refund?.status === 'PENDING')
    tags.push({ label: t('Awaiting reply'), tone: 'pending' });
  if (company && thread.refund?.status === 'REFUNDED')
    tags.push({ label: t('Credit refunded'), tone: 'neutral' });

  return (
    <ScalePressable
      onPress={() => router.push(`/chat/${thread.id}`)}
      testID={`chat-thread-${thread.id}`}
      scaleTo={0.985}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={
        thread.unread ? t('{{name}}, {{count}} unread', { name, count: thread.unread }) : name
      }
      style={[styles.row, !first && styles.rowBorder]}>
      <RemoteAvatar
        url={company ? null : thread.company.logoUrl}
        media={company ? thread.talent.photo : null}
        name={name}
        size={46}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.rowTop}>
          <AppText style={{ fontSize: 15, fontFamily: fonts.semibold, flex: 1 }} numberOfLines={1}>
            {name}
          </AppText>
          <AppText style={{ fontSize: 12, color: colors.textSecondary }}>
            {relativeStamp(thread.lastMessageAt ?? thread.unlockedAt)}
          </AppText>
          {thread.unread ? <PulseDot size={8} color={colors.primary} /> : null}
        </View>
        {thread.listing ? (
          <AppText
            style={{ color: colors.textSecondary, fontSize: 13, marginTop: 3 }}
            numberOfLines={1}>
            {thread.listing.title}
          </AppText>
        ) : null}
        <View style={styles.previewRow}>
          <AppText
            style={{
              flex: 1,
              fontSize: 14,
              color: thread.unread ? colors.text : colors.textSecondary,
              fontFamily: thread.unread ? fonts.medium : fonts.regular,
            }}
            numberOfLines={1}>
            {thread.lastMessagePreview ??
              (company ? t('Say hello to start the chat') : t('Waiting for the first message'))}
          </AppText>
          {thread.unread ? (
            <View style={styles.count}>
              <AppText
                maxFontSizeMultiplier={1.15}
                style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: 11 }}>
                {thread.unread}
              </AppText>
            </View>
          ) : null}
        </View>
        {tags.length ? (
          <View style={styles.tags}>
            {tags.map((tag) => (
              <Tag
                key={tag.label}
                label={tag.label}
                tone={tag.tone}
                bordered
                size="xs"
                style={{ paddingVertical: 5, borderRadius: 8 }}
              />
            ))}
          </View>
        ) : null}
      </View>
    </ScalePressable>
  );
}

/** Figma frame 26: chats list (role-aware). */
export function ChatList({ role }: { role: 'TALENT' | 'COMPANY' }) {
  const { t } = useTranslation();
  const tabPad = useTabBarPadding();
  const reduced = useReducedMotion();
  const threads = useThreads();
  const leads = useChatLeads(role === 'COMPANY');
  const billing = useBillingCatalog(role === 'COMPANY');
  const [unlock, setUnlock] = useState<ChatLead | null>(null);
  const applications = useMyApplications(undefined, role === 'TALENT');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const all = threads.items;
  const unread = all.filter((c) => c.unread > 0).length;
  const q = query.trim().toLowerCase();
  const list = all.filter(
    (c) =>
      !q ||
      `${c.company.name} ${c.talent.displayName} ${c.listing?.title ?? ''} ${c.lastMessagePreview ?? ''}`
        .toLowerCase()
        .includes(q)
  );

  return (
    <Screen>
      {role === 'COMPANY' ? <CompanyTopBar /> : null}
      <Header
        title={t('Chats')}
        back={false}
        right={
          <IconButton
            label={searching ? t('Close search') : t('Search chats')}
            style={styles.searchToggleBtn}
            onPress={() => {
              setSearching((v) => !v);
              setQuery('');
            }}>
            {searching ? (
              <X size={20} color={colors.text} />
            ) : (
              <Search size={20} color={colors.text} />
            )}
          </IconButton>
        }
      />
      <FlashList
        data={list}
        keyExtractor={(thread) => thread.id}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.gutter,
          paddingBottom: tabPad,
          paddingTop: 6,
        }}
        onEndReached={threads.loadMore}
        ListFooterComponent={
          threads.isFetchingNextPage ? (
            <ListSkeleton count={1} height={110} />
          ) : threads.hasNextPage ? (
            <Pressable
              onPress={threads.loadMore}
              style={{ padding: 18, alignItems: 'center' }}
              accessibilityRole="button">
              <AppText style={{ color: colors.primary, fontFamily: fonts.semibold }}>
                {t('Load more')}
              </AppText>
            </Pressable>
          ) : null
        }
        renderItem={({ item: thread, index }) => (
          <Card
            padded={false}
            style={{
              paddingHorizontal: 16,
              borderTopWidth: index === 0 ? 1 : 0,
              borderBottomWidth: index === list.length - 1 ? 1 : 0,
              borderTopLeftRadius: index === 0 ? radius.xl : 0,
              borderTopRightRadius: index === 0 ? radius.xl : 0,
              borderBottomLeftRadius: index === list.length - 1 ? radius.xl : 0,
              borderBottomRightRadius: index === list.length - 1 ? radius.xl : 0,
            }}>
            <ThreadRow
              thread={thread}
              first={index === 0}
              application={
                role === 'TALENT'
                  ? applications.items.find((a) => a.listingId === thread.listing?.id)
                  : undefined
              }
            />
          </Card>
        )}
        refreshControl={
          <RefreshControl
            refreshing={threads.isRefetching}
            onRefresh={() => {
              void threads.refetch();
              if (role === 'COMPANY') void leads.refetch();
            }}
            tintColor={colors.primary}
          />
        }
        ListHeaderComponent={
          <>
            {searching ? (
              <Animated.View
                entering={reduced ? undefined : FadeInDown.duration(180)}
                style={styles.search}>
                <Search size={18} color={colors.textMuted} />
                <TextInput
                  autoFocus
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('Search conversations')}
                  placeholderTextColor={colors.textPlaceholder}
                  style={styles.searchInput}
                />
              </Animated.View>
            ) : null}
            <FadeInView distance={8} style={styles.heroWrap}>
              <LinearGradient
                colors={gradients.velvetCrimson}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.hero}>
                <View style={styles.heroRing} />
                <AppText variant="eyebrow" style={{ fontSize: 11 }}>
                  {t('Your conversations')}
                </AppText>
                <AppText style={styles.heroTitle}>{t('Keep every deal moving forward.')}</AppText>
                <AppText style={{ color: colors.textOnDarkMuted, fontSize: 13, marginTop: 8 }}>
                  {t('{{count}} active conversations · {{unread}} unread', {
                    count: all.length,
                    unread,
                  })}
                </AppText>
                <View style={styles.heroIcon}>
                  <MessageSquareMore size={22} color="#FFF" strokeWidth={1.8} />
                  <View style={styles.heroBadge}>
                    <AppText
                      maxFontSizeMultiplier={1.15}
                      style={{ color: colors.primary, fontFamily: fonts.bold, fontSize: 11 }}>
                      {all.length}
                    </AppText>
                  </View>
                </View>
              </LinearGradient>
            </FadeInView>

            <NoteBox style={styles.note}>
              <Check size={16} color={colors.primary} />
              <AppText style={{ flex: 1, color: '#5B4A50', fontSize: 13, lineHeight: 19 }}>
                {role === 'TALENT'
                  ? t('Brands and producers start the chat. Your contact details stay hidden.')
                  : t(
                      'Applicants use {{applicant}} credit. Direct outreach uses {{low}}–{{high}} credits. Unanswered unlocks are refunded after {{hours}} hours.',
                      {
                        applicant: billing.data?.unlockCost ?? 1,
                        low: billing.data?.outreachCostLow ?? 2,
                        high: billing.data?.outreachCostHigh ?? 3,
                        hours: billing.data?.refundWindowHours ?? 72,
                      }
                    )}
              </AppText>
            </NoteBox>
            <View style={styles.sectionHead}>
              <AppText style={styles.section}>{t('Messages')}</AppText>
              {unread ? <Tag label={t('{{count}} unread', { count: unread })} size="sm" /> : null}
            </View>
            {role === 'COMPANY' &&
              (leads.data ?? [])
                .filter(
                  (lead) => !q || `${lead.name} ${lead.listing.title}`.toLowerCase().includes(q)
                )
                .map((lead) => (
                  <Card
                    key={lead.applicationId}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      marginBottom: 8,
                    }}>
                    <RemoteAvatar media={lead.photo} name={lead.name} size={38} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="bodyMedium" numberOfLines={1}>
                        {lead.name}
                      </AppText>
                      <AppText variant="caption" numberOfLines={1}>
                        {lead.listing.title}
                      </AppText>
                    </View>
                    <Button
                      label={t('Unlock ({{count}} credit)', { count: lead.cost })}
                      size="sm"
                      fullWidth={false}
                      variant="outline"
                      onPress={() => setUnlock(lead)}
                    />
                  </Card>
                ))}
          </>
        }
        ListEmptyComponent={
          threads.isPending ? (
            <ListSkeleton count={3} height={110} />
          ) : threads.error && !threads.data ? (
            <ErrorState error={threads.error} onRetry={() => void threads.refetch()} />
          ) : (
            <EmptyState
              icon={MessageSquareMore}
              title={q ? t('No conversations found') : t('No conversations yet')}
              body={
                q
                  ? undefined
                  : role === 'TALENT'
                    ? t(
                        'When a brand or producer messages you about an application, it shows up here.'
                      )
                    : t('Unlock a chat from an applicant to start talking.')
              }
            />
          )
        }
      />
      {unlock ? (
        <UnlockSheet
          key={unlock.applicationId}
          listingId={unlock.listing.id}
          talentId={unlock.talentId}
          talentName={unlock.name}
          visible
          onClose={() => setUnlock(null)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchToggleBtn: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.ink,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.text,
    padding: 0,
  },
  heroWrap: {
    borderRadius: 22,
  },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: 22,
    padding: 18,
    paddingRight: 80,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  heroRing: {
    position: 'absolute',
    left: -30,
    top: -40,
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 18,
    borderColor: 'rgba(242,169,59,0.06)',
  },
  heroTitle: {
    fontFamily: fonts.displayBold,
    color: '#F7F3EF',
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.4,
    marginTop: 8,
  },
  heroIcon: {
    position: 'absolute',
    right: 18,
    bottom: 20,
    width: 52,
    height: 52,
    borderRadius: 15,
    backgroundColor: colors.primary,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-6deg' }],
  },
  heroBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFF',
    borderWidth: 2,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 20,
    marginBottom: 12,
  },
  section: { fontFamily: fonts.displayBold, fontSize: 21, letterSpacing: -0.4, color: colors.ink },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 14 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  count: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
});
