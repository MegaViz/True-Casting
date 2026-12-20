import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { PROJECT_TYPES, type SocialPlatform } from '@/api/types';
import { AppText, DateField, SelectField, TextField, Toggle } from '@/components/ui';
import { fonts } from '@/theme';
import { Chips, Label, multiLabel } from '@/features/company/components/listing-editor/StepFields';
import type { DraftStepProps } from '@/features/company/components/listing-editor/useListingDraft';

const PLATFORMS: { value: SocialPlatform; label: string }[] = [
  { value: 'INSTAGRAM', label: 'Instagram' },
  { value: 'YOUTUBE', label: 'YouTube' },
  { value: 'FACEBOOK', label: 'Facebook' },
];

export function BasicsStep({ d, set, collab, lookups, setPicker }: DraftStepProps) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: 16 }}>
      {!collab ? (
        <View>
          <Label>{t('Project type')}</Label>
          <Chips
            options={PROJECT_TYPES.map((item) => ({ ...item, label: t(item.label) }))}
            value={d.projectType ? [d.projectType] : []}
            onChange={([projectType]) => set({ projectType: projectType ?? null })}
          />
        </View>
      ) : null}
      <TextField
        label={t('Title')}
        required
        error={
          d.title.length > 0 && d.title.trim().length < 5
            ? t('Title must be at least 5 characters.')
            : undefined
        }
        value={d.title}
        onChangeText={(v) => set({ title: v })}
        maxLength={140}
        placeholder={
          collab ? t('Festive glow creator campaign') : t('Young designer for a Telugu web series')
        }
      />
      <TextField
        label={t('Full brief')}
        required
        error={
          d.description.length > 0 && d.description.trim().length < 20
            ? t('Description must be at least 20 characters.')
            : undefined
        }
        value={d.description}
        onChangeText={(v) => set({ description: v })}
        multiline
        maxLength={5000}
      />
      <SelectField
        label={t('Talent categories')}
        required
        value={multiLabel(d.categoryCodes, lookups.category)}
        placeholder={t('Who are you looking for?')}
        strongValue
        showChevron
        onPress={() => setPicker('categories')}
      />
      <SelectField
        label={t('Languages')}
        required
        value={multiLabel(d.languageCodes, lookups.language)}
        placeholder={t('Select')}
        strongValue
        showChevron
        onPress={() => setPicker('languages')}
      />
      <SelectField
        label={t('Cities')}
        value={d.cityIds.map((c) => lookups.city(c)).join(', ')}
        placeholder={t('Select')}
        strongValue
        showChevron
        onPress={() => setPicker('cities')}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <AppText style={{ flex: 1, fontFamily: fonts.semibold }}>
          {t('Remote / work from anywhere')}
        </AppText>
        <Toggle value={d.isRemote} onChange={(v) => set({ isRemote: v })} />
      </View>
      {collab ? (
        <View>
          <Label>{t('Platforms')}</Label>
          <Chips
            multiple
            options={PLATFORMS}
            value={d.platforms}
            onChange={(v) => set({ platforms: v })}
          />
        </View>
      ) : (
        <TextField
          label={t('Shoot location')}
          value={d.locationText}
          onChangeText={(v) => set({ locationText: v })}
          maxLength={200}
        />
      )}
      <DateField
        label={t('Apply by')}
        value={d.applyBy}
        minimumDate={new Date()}
        onChange={(v) => set({ applyBy: v })}
      />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <DateField
          label={collab ? t('Campaign start') : t('Shoot start')}
          value={d.shootStart}
          minimumDate={new Date()}
          onChange={(v) => set({ shootStart: v })}
          containerStyle={{ flex: 1 }}
        />
        <DateField
          label={collab ? t('Campaign end') : t('Shoot end')}
          value={d.shootEnd}
          minimumDate={d.shootStart ? new Date(`${d.shootStart}T00:00:00`) : new Date()}
          onChange={(v) => set({ shootEnd: v })}
          containerStyle={{ flex: 1 }}
        />
      </View>
    </View>
  );
}
