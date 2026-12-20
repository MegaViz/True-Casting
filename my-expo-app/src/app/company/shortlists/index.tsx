import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Star, Trash2 } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { useCreateShortlist, useDeleteShortlist, useShortlists } from '@/api/company';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Header,
  IconButton,
  LoadingState,
  Screen,
  TextField,
} from '@/components/ui';
import { shortDate } from '@/lib/format';
import { colors, fonts, spacing } from '@/theme';

/** Shortlists: create, open, delete (§R4). */
export default function Shortlists() {
  const { t } = useTranslation();
  const lists = useShortlists();
  const create = useCreateShortlist();
  const remove = useDeleteShortlist();
  const [name, setName] = useState('');

  return (
    <Screen>
      <Header title={t('Shortlists')} />
      <FlashList
        data={lists.data?.items ?? []}
        keyExtractor={(list) => list.id}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.gutter,
          paddingTop: 10,
          paddingBottom: 40,
        }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        ListHeaderComponent={
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end', marginBottom: 14 }}>
            <TextField
              label={t('New shortlist')}
              value={name}
              onChangeText={setName}
              containerStyle={{ flex: 1 }}
              maxLength={80}
            />
            <Button
              label={t('Create')}
              size="md"
              fullWidth={false}
              disabled={name.trim().length < 2}
              loading={create.isPending}
              onPress={() => create.mutate(name.trim(), { onSuccess: () => setName('') })}
            />
          </View>
        }
        ListEmptyComponent={
          lists.isPending ? (
            <LoadingState />
          ) : lists.error && !lists.data ? (
            <ErrorState error={lists.error} onRetry={() => void lists.refetch()} />
          ) : (
            <EmptyState
              icon={Star}
              title={t('No shortlists yet')}
              body={t('Save talent from search or applicants to compare later.')}
            />
          )
        }
        renderItem={({ item: list }) => (
          <Card
            onPress={() => router.push(`/company/shortlists/${list.id}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <AppText style={{ fontFamily: fonts.semibold, fontSize: 16 }}>{list.name}</AppText>
              <AppText variant="small">
                {t('{{count}} saved · updated {{date}}', {
                  count: list.itemsCount,
                  date: shortDate(list.updatedAt),
                })}
              </AppText>
            </View>
            <IconButton
              label={t('Delete shortlist')}
              onPress={() =>
                Alert.alert(t('Delete this shortlist?'), list.name, [
                  { text: t('Cancel'), style: 'cancel' },
                  {
                    text: t('Delete'),
                    style: 'destructive',
                    onPress: () => remove.mutate(list.id),
                  },
                ])
              }>
              <Trash2 size={20} color={colors.textMuted} />
            </IconButton>
          </Card>
        )}
      />
    </Screen>
  );
}
