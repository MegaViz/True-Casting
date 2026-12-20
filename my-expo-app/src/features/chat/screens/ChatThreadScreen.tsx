import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBlockMember } from '@/api/account';
import {
  flattenMessages,
  upsertMessage,
  useAgreedTerms,
  useConfirmTerms,
  useMarkRead,
  useMessages,
  useSharePostLink,
  useThread,
  type MessagesData,
} from '@/api/chat';
import { keys } from '@/api/keys';
import { queryClient } from '@/api/queryClient';
import type { AgreedTerms, ChatThread } from '@/api/types';
import { useSession } from '@/auth/session';
import { ArrowRight, Ellipsis } from '@/components/icons';
import { ReportSheet } from '@/components/common/ReportSheet';
import {
  AppText,
  BottomSheet,
  Button,
  Header,
  IconButton,
  QueryView,
  ScalePressable,
  Screen,
  StatusBadge,
  Tag,
  TextField,
  TypingDots,
} from '@/components/ui';
import { useDecrypted } from '@/features/chat/hooks/useDecrypted';
import { MessageBubble, receiptState } from '@/features/chat/components/MessageBubble';
import { TermsSheet } from '@/features/chat/components/TermsSheet';
import { dayLabel, dayStarts } from '@/features/chat/utils/daySeparators';
import { useChatThread } from '@/features/chat/hooks/useChatThread';
import { dateRange, relativeStamp, rupees } from '@/lib/format';
import { joinThread, leaveThread, useRealtime } from '@/realtime/socket';
import { colors, fonts, radius, shadows } from '@/theme';

/** Figma frames 27–29: conversation with agreed terms, report and block. */
export default function ChatScreen() {
  const { threadId } = useLocalSearchParams<{ threadId: string }>();
  const thread = useThread(threadId);
  const { t } = useTranslation();
  return (
    <Screen>
      {!thread.data ? <Header title={t('Chat')} /> : null}
      <QueryView query={thread}>{(data) => <Conversation key={data.id} thread={data} />}</QueryView>
    </Screen>
  );
}

function TermsCard({
  terms,
  canConfirm,
  onConfirm,
  confirming,
}: {
  terms: AgreedTerms;
  canConfirm: boolean;
  onConfirm: () => void;
  confirming: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.terms}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="eyebrow" style={{ fontSize: 11.5 }}>
          {t('Agreed terms')}
        </AppText>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Tag label={t('Recorded in chat')} tone="outline" size="xs" />
          <StatusBadge status={terms.status === 'CONFIRMED' ? 'ACCEPTED' : 'PENDING'} size="xs" />
        </View>
      </View>
      <AppText
        style={{ fontFamily: fonts.displayBold, fontSize: 25, marginTop: 8, color: colors.ink }}>
        {rupees(terms.amountPaise)}
      </AppText>
      <AppText style={{ color: colors.textSecondary, fontSize: 13.5, marginTop: 4 }}>
        {[terms.deliverables, dateRange(terms.startDate, terms.endDate)]
          .filter(Boolean)
          .join(' · ')}
      </AppText>
      {terms.notes ? (
        <AppText variant="small" style={{ marginTop: 6 }}>
          {terms.notes}
        </AppText>
      ) : null}
      {canConfirm ? (
        <Button
          label={t('Confirm terms')}
          size="sm"
          style={{ marginTop: 14 }}
          loading={confirming}
          onPress={onConfirm}
        />
      ) : null}
    </View>
  );
}

function Conversation({ thread }: { thread: ChatThread }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const me = useSession((s) => s.user);
  const messages = useMessages(thread.id);
  const terms = useAgreedTerms(thread.id);
  const confirm = useConfirmTerms(thread.id);
  const markRead = useMarkRead(thread.id);
  const block = useBlockMember();
  const sharePost = useSharePostLink(thread.id);
  const typing = useRealtime((s) => s.typing[thread.id] ?? false);
  const peerOnline = useRealtime((s) => s.peerOnline[thread.id] ?? false);
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<null | 'report' | 'block' | 'terms' | 'post'>(null);
  const [postUrl, setPostUrl] = useState('');
  const company = thread.role === 'COMPANY';
  const peerName = company ? thread.talent.displayName : thread.company.name;

  useEffect(() => {
    joinThread(thread.id);
    return () => leaveThread(thread.id);
  }, [thread.id]);

  const raw = useMemo(() => flattenMessages(messages.data), [messages.data]);
  const decrypted = useDecrypted(thread, raw);
  // Encrypted rows show this install's plaintext (or a notice when it cannot read them).
  const list = useMemo(
    () =>
      raw.map((m) =>
        m.encrypted
          ? {
              ...m,
              text:
                decrypted.get(m.id) ??
                (decrypted.has(m.id)
                  ? t('This message could not be decrypted on this device.')
                  : ''),
            }
          : m
      ),
    [raw, decrypted, t]
  );
  const encrypted = thread.encryption === 'MLS';
  const newestId = list[list.length - 1]?.id;
  useEffect(() => {
    if (newestId && thread.unread > 0) markRead.mutate(Number(newestId));
    // Mark read when a newer message arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newestId]);

  const peerMemberId =
    list.find((m) => m.senderMemberId && m.senderMemberId !== me?.id)?.senderMemberId ?? null;
  const latestTerms = terms.data?.items.find((x) => x.status !== 'SUPERSEDED') ?? null;

  const { draft, rows, send, onType, retry } = useChatThread(thread, list, me?.id);
  const starts = useMemo(
    () => dayStarts(rows.map((r) => ({ key: r.key, createdAt: r.message.createdAt }))),
    [rows]
  );

  const waiting = !thread.canSend && thread.status === 'OPEN' && !company;
  const refundHint =
    company && thread.refund?.status === 'PENDING' && thread.refund.dueAt
      ? t('No reply by {{time}}: your credit is refunded automatically.', {
          time: relativeStamp(thread.refund.dueAt),
        })
      : null;
  const canSendNow = Boolean(draft.trim());

  return (
    <>
      <Header
        title={peerOnline ? `${peerName} · ${t('online')}` : peerName}
        right={
          <IconButton label={t('Chat options')} onPress={() => setMenu(true)}>
            <Ellipsis size={22} color={colors.text} />
          </IconButton>
        }
      />
      {thread.listing ? (
        <AppText
          variant="small"
          align="center"
          numberOfLines={1}
          style={{ paddingHorizontal: 20, paddingBottom: 6 }}>
          {thread.listing.title}
        </AppText>
      ) : null}
      <View style={styles.banner}>
        <AppText align="center" style={{ color: '#5B4A50', fontSize: 13, lineHeight: 19 }}>
          {encrypted
            ? thread.encryptedSince
              ? t('Messages before {{date}} are not end-to-end encrypted.', {
                  date: new Date(thread.encryptedSince).toLocaleDateString(),
                })
              : t('Messages are end-to-end encrypted.')
            : thread.contactsRevealed
              ? t(
                  'Contact details are now visible. Payments are agreed here and made outside the app.'
                )
              : t(
                  'Brands and producers start the chat. Inappropriate language is automatically reported to admin.'
                )}
        </AppText>
        {refundHint ? (
          <AppText align="center" style={{ color: '#5B4A50', fontSize: 12.5, marginTop: 4 }}>
            {refundHint}
          </AppText>
        ) : null}
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 60 : 0}>
        <FlashList
          data={rows}
          inverted
          keyExtractor={(row) => row.key}
          contentContainerStyle={{ padding: 18 }}
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          extraData={starts}
          renderItem={({ item }) => (
            <View>
              {starts.has(item.key) ? (
                <View style={styles.dayPill}>
                  <AppText align="center" variant="caption">
                    {dayLabel(item.message.createdAt)}
                  </AppText>
                </View>
              ) : null}
              <MessageBubble
                message={item.message}
                mine={item.message.senderMemberId === me?.id}
                local={item.local?.state}
                receipt={
                  item.message.senderMemberId === me?.id
                    ? receiptState(item.message.id, thread.peerReceipt)
                    : null
                }
                onRetry={
                  item.local &&
                  (() => {
                    if (item.local) void retry(item.local);
                  })
                }
              />
            </View>
          )}
          onEndReached={() => {
            if (messages.hasNextPage && !messages.isFetchingNextPage) void messages.fetchNextPage();
          }}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            typing ? (
              <Animated.View
                entering={reduced ? undefined : FadeInDown.duration(160)}
                style={styles.typingPill}>
                <TypingDots color={colors.primary} />
                <AppText variant="caption" style={{ color: colors.textSecondary }}>
                  {t('{{name}} is typing…', { name: peerName })}
                </AppText>
              </Animated.View>
            ) : rows.length === 0 && !messages.isPending ? (
              <AppText align="center" style={{ color: colors.textSecondary, marginVertical: 24 }}>
                {company ? t('Say hello to start the conversation.') : t('No messages yet.')}
              </AppText>
            ) : null
          }
          ListFooterComponent={
            latestTerms ? (
              <View style={{ marginBottom: 16 }}>
                <TermsCard
                  terms={latestTerms}
                  canConfirm={!company && latestTerms.status === 'PROPOSED'}
                  confirming={confirm.isPending}
                  onConfirm={() => confirm.mutate(latestTerms.id)}
                />
              </View>
            ) : null
          }
        />
        {waiting ? (
          <View style={[styles.waiting, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
            <AppText align="center" style={{ color: colors.textSecondary }}>
              {t('Waiting for {{name}} to start the chat. You can reply once they message you.', {
                name: peerName,
              })}
            </AppText>
          </View>
        ) : thread.status !== 'OPEN' ? (
          <View style={[styles.waiting, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}>
            <AppText align="center" style={{ color: colors.textSecondary }}>
              {thread.status === 'BLOCKED'
                ? t('This conversation is blocked.')
                : t('This conversation is closed.')}
            </AppText>
          </View>
        ) : (
          <>
            {company && !thread.contactsRevealed ? (
              <AppText variant="caption" align="center" style={styles.hidden}>
                {t('Phone, email and handles stay hidden until booking.')}
              </AppText>
            ) : null}
            <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}>
              <TextInput
                value={draft}
                onChangeText={onType}
                placeholder={company ? t('Write a message...') : t('Write a reply...')}
                placeholderTextColor={colors.textPlaceholder}
                style={styles.input}
                multiline
                maxLength={2000}
                accessibilityLabel={t('Message')}
                testID="chat-composer"
              />
              <ScalePressable
                accessibilityRole="button"
                accessibilityLabel={t('Send message')}
                testID="chat-send"
                onPress={send}
                disabled={!canSendNow}
                scaleTo={0.9}
                style={[styles.send, !canSendNow && { opacity: 0.45 }]}>
                <ArrowRight size={22} color="#FFF" strokeWidth={2.2} />
              </ScalePressable>
            </View>
          </>
        )}
      </KeyboardAvoidingView>

      <Modal visible={menu} transparent animationType="none" onRequestClose={() => setMenu(false)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenu(false)}>
          <Animated.View
            entering={reduced ? undefined : FadeIn.duration(140)}
            style={[styles.menu, { top: insets.top + 52 }]}>
            {thread.listing ? (
              <MenuItem
                label={company ? t('Open application') : t('Open listing')}
                onPress={() => {
                  setMenu(false);
                  if (thread.listing) {
                    router.push(
                      company
                        ? `/company/listing/${thread.listing.id}/applicants`
                        : `/listing/${thread.listing.id}`
                    );
                  }
                }}
              />
            ) : null}
            {company && thread.status === 'OPEN' ? (
              <MenuItem
                label={t('Log agreed terms')}
                onPress={() => {
                  setMenu(false);
                  setSheet('terms');
                }}
              />
            ) : null}
            {!company && thread.listing?.type === 'COLLAB' && thread.contactsRevealed ? (
              <MenuItem
                label={t('Share post link')}
                onPress={() => {
                  setMenu(false);
                  setSheet('post');
                }}
              />
            ) : null}
            <MenuItem
              label={t('Report')}
              danger
              onPress={() => {
                setMenu(false);
                setSheet('report');
              }}
            />
            {peerMemberId && thread.status !== 'BLOCKED' ? (
              <MenuItem
                label={t('Block')}
                onPress={() => {
                  setMenu(false);
                  setSheet('block');
                }}
              />
            ) : null}
          </Animated.View>
        </Pressable>
      </Modal>

      <ReportSheet
        visible={sheet === 'report'}
        onClose={() => setSheet(null)}
        targetType="THREAD"
        targetId={thread.id}
        evidence={
          encrypted
            ? list
                .filter((m) => m.encrypted && decrypted.get(m.id))
                .slice(-20)
                .map((m) => ({ messageId: m.id, text: decrypted.get(m.id) as string }))
            : undefined
        }
      />
      <TermsSheet threadId={thread.id} visible={sheet === 'terms'} onClose={() => setSheet(null)} />
      <BottomSheet
        visible={sheet === 'post'}
        onClose={() => setSheet(null)}
        eyebrow={t('Selected')}
        title={t('Share the live post')}
        footer={
          <Button
            label={t('Share link')}
            loading={sharePost.isPending}
            disabled={!/^https:\/\//.test(postUrl.trim())}
            onPress={() =>
              sharePost.mutate(postUrl.trim(), {
                onSuccess: (message) => {
                  queryClient.setQueryData<MessagesData>(keys.chat.messages(thread.id), (data) =>
                    upsertMessage(data, message)
                  );
                  setPostUrl('');
                  setSheet(null);
                },
              })
            }
          />
        }>
        <TextField
          label={t('Instagram, YouTube or Facebook link')}
          value={postUrl}
          onChangeText={setPostUrl}
          autoCapitalize="none"
          keyboardType="url"
          placeholder="https://instagram.com/reel/..."
        />
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'block'}
        onClose={() => setSheet(null)}
        eyebrow={t('Trust & safety')}
        title={t('Block {{name}}?', { name: peerName })}
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button
              label={t('Cancel')}
              variant="outline"
              style={{ flex: 1 }}
              onPress={() => setSheet(null)}
            />
            <Button
              label={t('Block')}
              style={{ flex: 1 }}
              loading={block.isPending}
              onPress={() =>
                peerMemberId &&
                block.mutate(peerMemberId, {
                  onSuccess: () => {
                    setSheet(null);
                    router.back();
                  },
                })
              }
            />
          </View>
        }>
        <AppText style={{ color: colors.textSecondary, fontSize: 16, lineHeight: 24 }}>
          {t(
            'The conversation closes and you will not see each other anywhere on True Casting. You can unblock any time from Settings.'
          )}
        </AppText>
      </BottomSheet>
    </>
  );
}

function MenuItem({
  label,
  onPress,
  danger,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable style={styles.menuItem} onPress={onPress} accessibilityRole="button">
      <AppText style={{ color: danger ? colors.primary : colors.text, fontSize: 16 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F5CBD4',
  },
  dayPill: {
    alignSelf: 'center',
    backgroundColor: colors.beigeSoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 10,
  },
  typingPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 8,
  },
  terms: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    padding: 16,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderRadius: 22,
    backgroundColor: colors.beigeSoft,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: { backgroundColor: colors.surface, paddingTop: 8, paddingHorizontal: 16 },
  waiting: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: colors.surface },
  menu: {
    position: 'absolute',
    right: 16,
    minWidth: 196,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 6,
    ...shadows.raised,
  },
  menuItem: { paddingHorizontal: 18, paddingVertical: 12 },
});
