import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { CatalogLookups } from '@/api/account';
import type { TalentSearchResult } from '@/api/types';
import { BadgeCheck } from '@/components/icons';
import { AppText, RemoteAvatar, ScalePressable } from '@/components/ui';
import { compactCount, rupees } from '@/lib/format';
import { colors, fonts, radius } from '@/theme';

export type TalentSegment = 'CREATOR' | 'CAST';

/** Two-column talent discovery card used on the company search tab. */
export function TalentCard({
  item,
  segment,
  lookups,
  onPress,
}: {
  item: TalentSearchResult;
  segment: TalentSegment;
  lookups: CatalogLookups;
  onPress: () => void;
}) {
  const { t } = useTranslation();

  return (
    <View style={{ flex: 1, paddingHorizontal: 5, paddingBottom: 10 }}>
      <ScalePressable
        accessibilityRole="button"
        scaleTo={0.97}
        onPress={onPress}
        style={styles.card}>
        <RemoteAvatar
          media={item.profilePhoto}
          name={item.displayName}
          size={160}
          rounded={0}
          style={{ width: '100%', height: undefined, aspectRatio: 1 }}
        />
        <View style={{ padding: 12, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <AppText style={styles.cardName} numberOfLines={1}>
              {item.stageName || item.displayName}
            </AppText>
            {item.kycVerified ? <BadgeCheck size={15} color={colors.status.selected.text} /> : null}
          </View>
          <AppText variant="caption" numberOfLines={1}>
            {[
              item.categoryCodes.map(lookups.category).slice(0, 2).join(' · '),
              lookups.city(item.cityId),
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
          <View style={styles.divider} />
          <AppText variant="caption">
            {segment === 'CREATOR'
              ? t('{{count}} followers', { count: compactCount(item.followersTotal) })
              : item.age
                ? t('{{age}} yrs', { age: item.age })
                : ' '}
          </AppText>
          {item.matchPercent != null ? (
            <AppText
              variant="caption"
              style={{ color: colors.primary, fontFamily: fonts.semibold }}>
              {t('{{percent}}% match', { percent: item.matchPercent })}
            </AppText>
          ) : null}
          {item.engagementRate != null ? (
            <AppText variant="caption">
              {t('{{rate}}% engagement', { rate: item.engagementRate })}
            </AppText>
          ) : null}
          {item.nicheCodes?.length ? (
            <AppText variant="caption" numberOfLines={1}>
              {item.nicheCodes.map(lookups.niche).join(' · ')}
            </AppText>
          ) : null}
          <AppText style={{ fontSize: 12.5, fontFamily: fonts.semibold, color: colors.ink }}>
            {segment === 'CREATOR' && item.reelRatePaise != null
              ? t('{{amount}} / reel', { amount: rupees(item.reelRatePaise) })
              : item.dayRatePaise
                ? t('{{amount}} / day', { amount: rupees(item.dayRatePaise) })
                : item.minRatePaise
                  ? t('from {{amount}}', { amount: rupees(item.minRatePaise) })
                  : ' '}
          </AppText>
        </View>
        <View style={styles.view}>
          <AppText style={{ color: colors.primary, fontFamily: fonts.semibold, fontSize: 12 }}>
            {t('View Profile')}
          </AppText>
        </View>
      </ScalePressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardName: { fontFamily: fonts.displaySemi, fontSize: 14.5, flexShrink: 1 },
  divider: { height: 1, backgroundColor: colors.divider, marginVertical: 5 },
  view: {
    marginHorizontal: 10,
    marginBottom: 10,
    height: 34,
    borderRadius: 9,
    backgroundColor: colors.primarySofter,
    borderWidth: 1,
    borderColor: '#F3BCC7',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
