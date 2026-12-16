import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';

import { newId } from '@/api/client';
import { errorMessage } from '@/api/errors';
import {
  SUPPORT_STATUS_LABEL as STATUS_LABEL,
  useMarkSupportRead,
  useSendSupportMessage,
  useSupportMessages,
  useSupportThread,
} from '@/api/support';
import {
  AppText,
  Button,
  Header,
  QueryView,
  Screen,
  ScrollBody,
  Tag,
  TextField,
} from '@/components/ui';
import { relativeStamp } from '@/lib/format';
import { colors, fonts, radius } from '@/theme';

interface Outgoing {
  clientMsgId: string;
  text: string;
  state: 'sending' | 'failed';
  error?: string;
}

/** One support conversation: plain text, sending and failed states with retry. */
export default function SupportThreadScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const thread = useSupportThread(id);
  const messages = useSupportMessages(id);
  const send = useSendSupportMessage(id);
  const markRead = useMarkSupportRead(id);
  const [text, setText] = useState('');
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const lastSeen = useRef<string | undefined>(undefined);
  const last = messages.messages.at(-1)?.id;

  useEffect(() => {
    if (last && last !== lastSeen.current) {
      lastSeen.current = last;
      markRead.mutate();
    }
    // markRead is stable enough; only a new last message triggers it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [last]);

  const delivered = new Set(messages.messages.map((m) => m.clientMsgId));
  const pending = outgoing.filter((o) => !delivered.has(o.clientMsgId));

  const deliver = async (item: Outgoing) => {
    setOutgoing((all) => [
      ...all.filter((o) => o.clientMsgId !== item.clientMsgId),
      { ...item, state: 'sending', error: undefined },
    ]);
    try {
      await send.mutateAsync({ text: item.text, clientMsgId: item.clientMsgId });
    } catch (e) {
      setOutgoing((all) =>
        all.map((o) =>
          o.clientMsgId === item.clientMsgId ? { ...o, state: 'failed', error: errorMessage(e) } : o
        )
      );
    }
  };

  return (
    <Screen>
      <Header title={thread.data?.subject ?? t('Support')} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <QueryView query={thread}>
          {(data) => (
            <>
              <ScrollBody contentContainerStyle={{ gap: 10, paddingTop: 8 }}>
                <Tag label={t(STATUS_LABEL[data.status])} size="xs" />
                {data.status === 'RESOLVED' ? (
                  <AppText variant="caption">
                    {t('This conversation is resolved. Writing again reopens it.')}
                  </AppText>
                ) : null}
                {messages.hasNextPage ? (
                  <Button
                    label={t('Show earlier messages')}
                    variant="ghost"
                    loading={messages.isFetchingNextPage}
                    onPress={() => void messages.fetchNextPage()}
                  />
                ) : null}
                {messages.messages.map((m) => (
                  <View
                    key={m.id}
                    style={[styles.bubble, m.fromStaff ? styles.theirs : styles.mine]}>
                    <AppText variant="caption">
                      {m.fromStaff ? t('True Casting team') : t('You')} ·{' '}
                      {relativeStamp(m.createdAt)}
                    </AppText>
                    <AppText selectable style={styles.text}>
                      {m.text}
                    </AppText>
                  </View>
                ))}
                {pending.map((o) => (
                  <View key={o.clientMsgId} style={[styles.bubble, styles.mine]}>
                    <AppText style={styles.text}>{o.text}</AppText>
                    {o.state === 'sending' ? (
                      <AppText variant="caption">{t('Sending…')}</AppText>
                    ) : (
                      <Pressable accessibilityRole="button" onPress={() => void deliver(o)}>
                        <AppText style={{ color: colors.primary, fontSize: 12 }}>
                          {t('Not sent. Tap to retry.')}
                          {o.error ? ` ${o.error}` : ''}
                        </AppText>
                      </Pressable>
                    )}
                  </View>
                ))}
              </ScrollBody>
              <View style={styles.composer}>
                <TextField
                  label={t('Message')}
                  testID="support-composer"
                  value={text}
                  onChangeText={setText}
                  maxLength={4000}
                  multiline
                  containerStyle={{ flex: 1 }}
                />
                <Button
                  label={t('Send')}
                  disabled={!text.trim()}
                  onPress={() => {
                    const item: Outgoing = { clientMsgId: newId(), text, state: 'sending' };
                    setText('');
                    void deliver(item);
                  }}
                />
              </View>
            </>
          )}
        </QueryView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '85%', borderRadius: radius.md, padding: 12, gap: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.primarySofter },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.surface },
  text: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
