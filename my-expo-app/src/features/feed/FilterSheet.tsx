import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { FeedFilters } from '@/api/talent';
import type { Catalog, CompensationType, Gender, SocialPlatform } from '@/api/types';
import { AppText, BottomSheet, Button, SelectChip, TextField } from '@/components/ui';
import { GENDERS } from '@/features/listings/present';
import { prefs } from '@/lib/storage';
import { fonts } from '@/theme';

type FeedType = 'COLLAB' | 'CASTING';

const PAY_TYPES: { value: CompensationType; label: string }[] = [
  { value: 'PAID', label: 'Paid' },
  { value: 'BARTER', label: 'Barter' },
  { value: 'AFFILIATE', label: 'Affiliate' },
  { value: 'REIMBURSEMENT', label: 'Reimbursement' },
];
const PLATFORMS: { value: SocialPlatform; label: string }[] = [
  { value: 'INSTAGRAM', label: 'Instagram' },
  { value: 'YOUTUBE', label: 'YouTube' },
  { value: 'FACEBOOK', label: 'Facebook' },
];

const key = (type: FeedType) => `feed.filters.${type}`;

/** Filters persisted per feed (§R3). */
export function loadFilters(type: FeedType): FeedFilters {
  return prefs.getJson<FeedFilters>(key(type)) ?? {};
}

export function countFilters(filters: FeedFilters) {
  return Object.entries(filters).filter(([k, v]) => k !== 'q' && v !== undefined && v !== '')
    .length;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 22 }}>
      <AppText style={{ fontFamily: fonts.semibold, fontSize: 16, marginBottom: 12 }}>
        {title}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{children}</View>
    </View>
  );
}

interface FilterSheetProps {
  visible: boolean;
  type: FeedType;
  catalog: Catalog | undefined;
  value: FeedFilters;
  onApply: (filters: FeedFilters) => void;
  onClose: () => void;
}

/** Mounted only while open, so the draft always starts from the applied filters. */
export function FilterSheet(props: FilterSheetProps) {
  return props.visible ? <FilterForm {...props} /> : null;
}

function FilterForm({ visible, type, catalog, value, onApply, onClose }: FilterSheetProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<FeedFilters>(value);

  const patch = (p: Partial<FeedFilters>) => setDraft((d) => ({ ...d, ...p }));
  const toggle = <K extends keyof FeedFilters>(k: K, v: FeedFilters[K]) =>
    patch({ [k]: draft[k] === v ? undefined : v } as Partial<FeedFilters>);
  const castingCategories = (catalog?.categories ?? []).filter(
    (c) => c.kind === 'TALENT' && (c.track === 'CASTING' || c.track === 'BOTH')
  );

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      eyebrow={t('Filter')}
      title={t('Refine matches')}
      footer={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button
            label={t('Reset')}
            variant="outline"
            style={{ flex: 1 }}
            onPress={() => setDraft({ q: value.q })}
          />
          <Button
            label={t('Show results')}
            style={{ flex: 2 }}
            onPress={() => {
              prefs.setJson(key(type), { ...draft, q: undefined });
              onApply(draft);
              onClose();
            }}
          />
        </View>
      }>
      {type === 'COLLAB' ? (
        <>
          <Section title={t('Pay type')}>
            {PAY_TYPES.map((p) => (
              <SelectChip
                key={p.value}
                size="sm"
                label={t(p.label)}
                selected={draft.payType === p.value}
                onPress={() => toggle('payType', p.value)}
              />
            ))}
          </Section>
          <Section title={t('Platform')}>
            {PLATFORMS.map((p) => (
              <SelectChip
                key={p.value}
                size="sm"
                label={p.label}
                selected={draft.platform === p.value}
                onPress={() => toggle('platform', p.value)}
              />
            ))}
          </Section>
        </>
      ) : (
        <>
          <Section title={t('Role')}>
            {castingCategories.map((c) => (
              <SelectChip
                key={c.code}
                size="sm"
                label={c.label}
                selected={draft.category === c.code}
                onPress={() => toggle('category', c.code)}
              />
            ))}
          </Section>
          <Section title={t('Gender')}>
            {GENDERS.map((g) => (
              <SelectChip
                key={g.value}
                size="sm"
                label={t(g.label)}
                selected={draft.gender === g.value}
                onPress={() => toggle('gender', g.value as Gender)}
              />
            ))}
          </Section>
          <View style={{ marginBottom: 22 }}>
            <TextField
              label={t('My age (shows roles that fit)')}
              value={draft.age ? String(draft.age) : ''}
              onChangeText={(v) => {
                const n = Number(v.replace(/\D/g, '').slice(0, 2));
                patch({ age: n > 0 ? n : undefined });
              }}
              keyboardType="number-pad"
            />
          </View>
        </>
      )}
      <Section title={t('City')}>
        {(catalog?.cities ?? []).map((c) => (
          <SelectChip
            key={c.id}
            size="sm"
            label={c.label}
            selected={draft.city === c.id}
            onPress={() => toggle('city', c.id)}
          />
        ))}
      </Section>
      <Section title={t('Language')}>
        {(catalog?.languages ?? []).map((l) => (
          <SelectChip
            key={l.code}
            size="sm"
            label={l.label}
            selected={draft.lang === l.code}
            onPress={() => toggle('lang', l.code)}
          />
        ))}
      </Section>
    </BottomSheet>
  );
}
