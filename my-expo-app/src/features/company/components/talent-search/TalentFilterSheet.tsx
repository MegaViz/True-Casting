import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Catalog, Gender, SocialPlatform, TalentSearchFilters } from '@/api/types';
import { AppText, BottomSheet, Button, SelectChip } from '@/components/ui';
import { AGE, type Bucket, FOLLOWERS, RATE } from '@/features/company/utils/filterBuckets';
import { fonts } from '@/theme';
import type { TalentSegment } from '@/features/company/components/talent-search/TalentCard';

const HEIGHT: Bucket[] = [
  { label: 'Under 160', max: 159 },
  { label: '160–175', min: 160, max: 175 },
  { label: '175+', min: 175 },
];
const GENDER: { label: string; value: Gender | undefined }[] = [
  { label: 'Woman', value: 'FEMALE' },
  { label: 'Man', value: 'MALE' },
  { label: 'Any', value: undefined },
];
const PLATFORMS: { value: SocialPlatform; label: string }[] = [
  { value: 'INSTAGRAM', label: 'Instagram' },
  { value: 'YOUTUBE', label: 'YouTube' },
  { value: 'FACEBOOK', label: 'Facebook' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginBottom: 18 }}>
      <AppText style={{ fontSize: 15, fontFamily: fonts.semibold, marginBottom: 10 }}>
        {title}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

const same = (a: Bucket, min?: number, max?: number) => a.min === min && a.max === max;

/** Filter sheet for company talent discovery (Creators and Cast tracks). */
export function TalentFilterSheet({
  visible,
  onClose,
  segment,
  trackCodes,
  catalog,
  draft,
  setDraft,
  onApply,
}: {
  visible: boolean;
  onClose: () => void;
  segment: TalentSegment;
  trackCodes: string[];
  catalog: Catalog | undefined;
  draft: TalentSearchFilters;
  setDraft: Dispatch<SetStateAction<TalentSearchFilters>>;
  onApply: () => void;
}) {
  const { t } = useTranslation();
  const cast = segment === 'CAST';

  const set = <K extends keyof TalentSearchFilters>(k: K, v: TalentSearchFilters[K]) =>
    setDraft((d) => ({ ...d, [k]: d[k] === v ? undefined : v }));

  const setRange = (
    a: 'screenAgeMin' | 'heightMin' | 'followersMin' | 'rateMin',
    b: 'screenAgeMax' | 'heightMax' | 'followersMax' | 'rateMax',
    bucket: Bucket
  ) =>
    setDraft((d) =>
      same(bucket, d[a], d[b])
        ? { ...d, [a]: undefined, [b]: undefined }
        : { ...d, [a]: bucket.min, [b]: bucket.max }
    );

  const buckets = (
    items: Bucket[],
    a: 'screenAgeMin' | 'heightMin' | 'followersMin' | 'rateMin',
    b: 'screenAgeMax' | 'heightMax' | 'followersMax' | 'rateMax'
  ) =>
    items.map((x) => (
      <SelectChip
        key={x.label}
        size="sm"
        label={x.label}
        selected={same(x, draft[a], draft[b])}
        onPress={() => setRange(a, b, x)}
      />
    ));

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      eyebrow={cast ? t('Cast') : t('Creators')}
      title={t('Filter talent')}
      footer={
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button
            label={t('Clear all')}
            variant="outline"
            style={{ flex: 1 }}
            onPress={() => setDraft({ sort: 'relevance' })}
          />
          <Button label={t('Apply filters')} style={{ flex: 2 }} onPress={onApply} />
        </View>
      }>
      <Section title={cast ? t('Casting category') : t('Creator category')}>
        {(catalog?.categories ?? [])
          .filter((c) => trackCodes.includes(c.code))
          .map((c) => (
            <SelectChip
              key={c.code}
              size="sm"
              label={c.label}
              selected={draft.categories === c.code}
              onPress={() => set('categories', c.code)}
            />
          ))}
      </Section>
      {cast ? (
        <>
          <Section title={t('Gender')}>
            {GENDER.map((g) => (
              <SelectChip
                key={g.label}
                size="sm"
                label={t(g.label)}
                selected={draft.gender === g.value}
                onPress={() => setDraft((d) => ({ ...d, gender: g.value }))}
              />
            ))}
          </Section>
          <Section title={t('Screen age')}>{buckets(AGE, 'screenAgeMin', 'screenAgeMax')}</Section>
          <Section title={t('Height')}>{buckets(HEIGHT, 'heightMin', 'heightMax')}</Section>
        </>
      ) : (
        <>
          <Section title={t('Niche')}>
            {(catalog?.niches ?? []).map((n) => (
              <SelectChip
                key={n.code}
                size="sm"
                label={n.label}
                selected={draft.niche === n.code}
                onPress={() => set('niche', n.code)}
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
                onPress={() => set('platform', p.value)}
              />
            ))}
          </Section>
          <Section title={t('Followers')}>
            {buckets(FOLLOWERS, 'followersMin', 'followersMax')}
          </Section>
        </>
      )}
      <Section title={cast ? t('Day rate') : t('Rate range')}>
        {buckets(RATE, 'rateMin', 'rateMax')}
      </Section>
      <Section title={t('City')}>
        {(catalog?.cities ?? []).map((c) => (
          <SelectChip
            key={c.id}
            size="sm"
            label={c.label}
            selected={draft.city === c.id}
            onPress={() => set('city', c.id)}
          />
        ))}
      </Section>
      <Section title={t('Language')}>
        {(catalog?.languages ?? []).map((l) => (
          <SelectChip
            key={l.code}
            size="sm"
            label={l.label}
            selected={draft.languages === l.code}
            onPress={() => set('languages', l.code)}
          />
        ))}
      </Section>
      <Section title={t('Engagement')}>
        {[2, 4, 6].map((rate) => (
          <SelectChip
            key={rate}
            size="sm"
            label={`${rate}%+`}
            selected={draft.engagementMin === rate}
            onPress={() => set('engagementMin', rate)}
          />
        ))}
      </Section>
      <Section title={t('Availability and stats')}>
        <SelectChip
          size="sm"
          label={t('Willing to travel')}
          selected={draft.willingToTravel === 'true'}
          onPress={() => set('willingToTravel', 'true')}
        />
        <SelectChip
          size="sm"
          label={t('Verified stats only')}
          selected={draft.verifiedStats === 'true'}
          onPress={() => set('verifiedStats', 'true')}
        />
      </Section>
      <Section title={t('ID verified only')}>
        <SelectChip
          size="sm"
          label={t('Yes')}
          selected={draft.kycApproved === 'true'}
          onPress={() => set('kycApproved', 'true')}
        />
      </Section>
    </BottomSheet>
  );
}
