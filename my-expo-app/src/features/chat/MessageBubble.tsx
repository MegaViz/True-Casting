import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ChatMessage, ChatReceipt, ReceiptState } from '@/api/types';
import { AlertCircle, Check, CheckCheck, Clock, Link2 } from '@/components/icons';
import { AppText, ScalePressable } from '@/components/ui';
import { timeOfDay } from '@/lib/format';
import { openUrl } from '@/lib/links';
import { colors, fonts, radius } from '@/theme';

const MASK = /(\[(?:number|email|link|handle) hidden\])/;
const IS_MASK = /^\[(?:number|email|link|handle) hidden\]$/;

/** Text with masked contact segments rendered as small chips (§R5). */
export function MaskedText({ text, mine }: { text: string; mine: boolean }) {
  const parts = text.split(MASK);
  return (
    <Text style={[styles.text, { color: mine ? '#FFF' : colors.text }]}>
      {parts.map((part, i) =>
        IS_MASK.test(part) ? (
          <Text key={i} style={[styles.chip, mine ? styles.chipMine : styles.chipTheirs]}>
            {` ${part.slice(1, -1)} `}
          </Text>
        ) : (
          <Text key={i}>{part}</Text>
        )
      )}
    </Text>
  );
}

export type LocalState = 'sending' | 'failed';

/** Tick state of one of my messages against the other side's pointers. */
export function receiptState(
  messageId: string,
  peer: ChatReceipt | null | undefined
): ReceiptState | null {
  if (!peer || !/^\d+$/.test(messageId)) return null;
  const id = BigInt(messageId);
  if (peer.lastReadMessageId !== null && id <= BigInt(peer.lastReadMessageId)) return 'read';
  if (id <= BigInt(peer.lastDeliveredMessageId)) return 'delivered';
  return 'sent';
}

export function MessageBubble({
  message,
  mine,
  local,
  receipt,
  onRetry,
}: {
  message: Pick<ChatMessage, 'text' | 'createdAt' | 'kind' | 'removed' | 'meta'>;
  mine: boolean;
  local?: LocalState;
  receipt?: ReceiptState | null;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();

  if (message.kind === 'SYSTEM' || message.kind === 'AGREED_TERMS') {
    return (
      <View style={styles.system}>
        <AppText
          align="center"
          style={{ color: colors.textSecondary, fontSize: 13, lineHeight: 19 }}>
          {message.text}
        </AppText>
      </View>
    );
  }

  if (message.kind === 'POST_LINK') {
    const url = typeof message.meta?.url === 'string' ? message.meta.url : message.text;
    return (
      <ScalePressable
        style={styles.postLink}
        scaleTo={0.98}
        onPress={() => void openUrl(url)}
        accessibilityRole="link">
        <View style={styles.postIcon}>
          <Link2 size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText style={{ fontFamily: fonts.semibold }}>{t('Published post')}</AppText>
          <AppText variant="small" numberOfLines={1}>
            {url}
          </AppText>
        </View>
      </ScalePressable>
    );
  }

  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
      <View
        style={[
          styles.bubble,
          mine ? styles.mine : styles.theirs,
          local === 'failed' && styles.failed,
        ]}>
        {message.removed ? (
          <AppText
            weight="italic"
            style={{
              color: mine ? 'rgba(255,255,255,0.8)' : colors.textSecondary,
            }}>
            {t('This message was removed by moderation.')}
          </AppText>
        ) : (
          <MaskedText text={message.text} mine={mine} />
        )}
        <View style={styles.meta}>
          {local === 'sending' ? <Clock size={11} color="rgba(255,255,255,0.75)" /> : null}
          <AppText
            style={{
              fontSize: 11.5,
              color: mine ? 'rgba(255,255,255,0.78)' : colors.textSecondary,
            }}>
            {local === 'sending' ? t('Sending…') : timeOfDay(message.createdAt)}
          </AppText>
          {receipt && !local ? (
            <View
              accessible
              accessibilityLabel={
                receipt === 'read'
                  ? t('Read')
                  : receipt === 'delivered'
                    ? t('Delivered')
                    : t('Sent')
              }>
              {receipt === 'sent' ? (
                <Check size={12} color="rgba(255,255,255,0.78)" />
              ) : (
                <CheckCheck
                  size={12}
                  color={receipt === 'read' ? '#BAE6FD' : 'rgba(255,255,255,0.78)'}
                />
              )}
            </View>
          ) : null}
        </View>
      </View>
      {local === 'failed' ? (
        <Pressable onPress={onRetry} style={styles.retry} accessibilityRole="button" hitSlop={8}>
          <AlertCircle size={14} color={colors.primary} />
          <AppText style={{ color: colors.primary, fontSize: 12.5, fontFamily: fonts.semibold }}>
            {t('Not sent · tap to retry')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 21 },
  chip: { fontFamily: fonts.semibold, fontSize: 12, borderRadius: 6, overflow: 'hidden' },
  chipMine: { backgroundColor: 'rgba(255,255,255,0.22)', color: '#FFF' },
  chipTheirs: { backgroundColor: colors.primarySoft, color: colors.primary },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 7,
    borderRadius: 18,
  },
  theirs: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 6,
  },
  mine: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 6,
  },
  failed: { opacity: 0.6 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', marginTop: 4 },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  system: {
    alignSelf: 'center',
    maxWidth: '90%',
    backgroundColor: colors.beigeSoft,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  postLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primarySoft,
    padding: 14,
  },
  postIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
