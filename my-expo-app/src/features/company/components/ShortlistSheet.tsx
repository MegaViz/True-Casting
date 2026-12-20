import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useCreateShortlist, useShortlistItem, useShortlists } from '@/api/company';
import { AppText, BottomSheet, Button, TextField } from '@/components/ui';
import { colors, fonts, radius } from '@/theme';

/** Save a talent to one of the company's shortlists (or a new one). */
export function ShortlistSheet({
  talentId,
  visible,
  onClose,
}: {
  talentId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const lists = useShortlists();
  const create = useCreateShortlist();
  const item = useShortlistItem();
  const [name, setName] = useState('');

  const add = (shortlistId: string) =>
    item.mutate({ shortlistId, talentId }, { onSuccess: onClose });

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      eyebrow={t('Shortlists')}
      title={t('Save to shortlist')}>
      <View
        style={{ backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' }}>
        {(lists.data?.items ?? []).map((list, i) => (
          <Pressable
            key={list.id}
            onPress={() => add(list.id)}
            accessibilityRole="button"
            style={{
              padding: 18,
              borderTopWidth: i ? 1 : 0,
              borderTopColor: colors.divider,
              flexDirection: 'row',
            }}>
            <AppText style={{ flex: 1, fontFamily: fonts.medium }}>{list.name}</AppText>
            <AppText variant="small">{t('{{count}} saved', { count: list.itemsCount })}</AppText>
          </Pressable>
        ))}
      </View>
      <View
        style={{
          flexDirection: 'row',
          gap: 10,
          alignItems: 'flex-end',
          marginTop: 16,
          marginBottom: 8,
        }}>
        <TextField
          label={t('New shortlist')}
          required
          error={
            name.length > 0 && name.trim().length < 2
              ? t('Name must be at least 2 characters.')
              : undefined
          }
          value={name}
          onChangeText={setName}
          maxLength={80}
          containerStyle={{ flex: 1 }}
          placeholder={t('Festive campaign')}
        />
        <Button
          label={t('Create')}
          size="md"
          fullWidth={false}
          disabled={name.trim().length < 2}
          loading={create.isPending}
          onPress={() =>
            create.mutate(name.trim(), {
              onSuccess: (list) => {
                setName('');
                add(list.id);
              },
            })
          }
        />
      </View>
    </BottomSheet>
  );
}
