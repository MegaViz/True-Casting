import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { newId } from '@/api/client';
import { errorMessage, isApiError } from '@/api/errors';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_STATUS_LABEL as STATUS_LABEL,
  type SupportCategory,
  useOpenSupportThread,
  useSupportThreads,
} from '@/api/support';
import { useSession } from '@/auth/session';
import {
  AppText,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  Header,
  InlineError,
  QueryView,
  Screen,
  ScrollBody,
  SelectChip,
  Tag,
  TextField,
} from '@/components/ui';
import { relativeStamp } from '@/lib/format';
import { useFieldErrors } from '@/hooks/useFieldErrors';
import { length } from '@truecasting/validation';
import { colors, fonts } from '@/theme';

/** Support conversations with the True Casting team, and a new one (or an appeal). */
export default function SupportScreen() {
  const { t } = useTranslation();
  const threads = useSupportThreads();
  const open = useOpenSupportThread();
  const suspended = useSession((s) => s.user?.status === 'SUSPENDED');
  const [composing, setComposing] = useState(false);
  const [category, setCategory] = useState<SupportCategory>('ACCOUNT');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      subject: {
        label: 'Subject',
        required: true,
        rules: [length('Subject', { min: 3, max: 120 })],
      },
      text: { label: 'Message', required: true, rules: [length('Message', { max: 4000 })] },
    },
    { subject, text }
  );
  const appealOpen = threads.items.some(
    (thread) => thread.category === 'APPEAL' && thread.status !== 'RESOLVED'
  );

  const start = (appeal: boolean) => {
    setCategory(appeal ? 'APPEAL' : 'ACCOUNT');
    setSubject(appeal ? t('Appeal my suspension') : '');
    setText('');
    setError(null);
    form.reset();
    setComposing(true);
  };

  const submit = async () => {
    setError(null);
    if (!form.validate()) return;
    try {
      const thread = await open.mutateAsync({
        category,
        subject: subject.trim(),
        text,
        clientMsgId: newId(),
      });
      setComposing(false);
      router.push(`/support/${thread.id}` as Href);
    } catch (e) {
      if (!(isApiError(e) && form.setServerErrors(e.fieldErrors))) setError(errorMessage(e));
    }
  };

  return (
    <Screen>
      <Header title={t('Support')} />
      <ScrollBody contentContainerStyle={{ gap: 12, paddingTop: 8 }}>
        <AppText style={{ color: colors.textSecondary }}>
          {t('Write to the True Casting team. We reply here and notify you.')}
        </AppText>
        <Button label={t('New conversation')} onPress={() => start(false)} />
        {suspended && !appealOpen ? (
          <Button label={t('Appeal this decision')} variant="outline" onPress={() => start(true)} />
        ) : null}
        <QueryView query={threads}>
          {() =>
            threads.items.length === 0 ? (
              <EmptyState
                title={t('No conversations yet')}
                body={t('Start one and our team will reply here.')}
              />
            ) : (
              <View style={{ gap: 10 }}>
                {threads.items.map((thread) => (
                  <Card
                    key={thread.id}
                    onPress={() => router.push(`/support/${thread.id}` as Href)}
                    style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <AppText style={styles.subject} numberOfLines={1}>
                        {thread.subject}
                      </AppText>
                      <AppText variant="caption">{relativeStamp(thread.lastMessageAt)}</AppText>
                    </View>
                    {thread.unread > 0 ? (
                      <Tag label={t('{{count}} new', { count: thread.unread })} size="xs" />
                    ) : null}
                    <Tag label={t(STATUS_LABEL[thread.status])} size="xs" />
                  </Card>
                ))}
                {threads.hasNextPage ? (
                  <Button
                    label={t('Load more')}
                    variant="ghost"
                    loading={threads.isFetchingNextPage}
                    onPress={() => void threads.fetchNextPage()}
                  />
                ) : null}
              </View>
            )
          }
        </QueryView>
      </ScrollBody>

      <BottomSheet
        visible={composing}
        onClose={() => setComposing(false)}
        title={category === 'APPEAL' ? t('Appeal') : t('New conversation')}>
        <View style={{ gap: 12 }}>
          {category !== 'APPEAL' ? (
            <View style={styles.chips}>
              {SUPPORT_CATEGORIES.map((option) => (
                <SelectChip
                  key={option.value}
                  label={t(option.label)}
                  selected={category === option.value}
                  onPress={() => setCategory(option.value)}
                />
              ))}
            </View>
          ) : null}
          <TextField
            label={t('Subject')}
            required
            {...form.field('subject')}
            value={subject}
            onChangeText={setSubject}
            maxLength={120}
          />
          <TextField
            label={category === 'APPEAL' ? t('Why should we lift the suspension?') : t('Message')}
            required
            {...form.field('text')}
            value={text}
            onChangeText={setText}
            maxLength={4000}
            multiline
          />
          <InlineError message={error} />
          <Button
            label={category === 'APPEAL' ? t('Send appeal') : t('Start conversation')}
            loading={open.isPending}
            onPress={() => void submit()}
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14 },
  subject: { fontFamily: fonts.semibold, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
