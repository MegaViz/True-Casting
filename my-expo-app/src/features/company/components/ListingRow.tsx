import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ListingSummary } from '@/api/types';
import { Clapperboard, Megaphone, UsersRound } from '@/components/icons';
import { AppText, Card, StatusBadge, Tag } from '@/components/ui';
import { shortDate } from '@/lib/format';
import { colors, fonts, radius } from '@/theme';

/** Company listing summary card (My listings, dashboard). */
export function ListingRow({ listing }: { listing: ListingSummary }) {
  const { t } = useTranslation();
  const Icon = listing.type === 'CASTING' ? Clapperboard : Megaphone;
  return (
    <Card
      onPress={() => router.push(`/company/listing/${listing.id}`)}
      style={{ padding: 15, gap: 11 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <View style={[styles.icon, listing.type === 'CASTING' && { backgroundColor: colors.ink }]}>
          <Icon size={18} color={listing.type === 'CASTING' ? '#FFF' : colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText style={{ color: colors.textSecondary, fontSize: 12, fontFamily: fonts.medium }}>
            {listing.type === 'CASTING' ? t('Casting Call') : t('Brand Collab')}
          </AppText>
          <AppText
            style={{ fontFamily: fonts.displaySemi, fontSize: 16.5, marginTop: 1 }}
            numberOfLines={2}>
            {listing.title || t('Untitled draft')}
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <StatusBadge status={listing.status} size="xs" />
          {listing.newApplicantsCount > 0 ? (
            <Tag
              size="xs"
              tone="spotlight"
              label={t('{{count}} new', { count: listing.newApplicantsCount })}
            />
          ) : null}
        </View>
      </View>
      <View style={styles.foot}>
        <UsersRound size={15} color={colors.textSecondary} />
        <AppText variant="small" style={{ flex: 1, fontFamily: fonts.medium }}>
          {t('{{count}} applicants', { count: listing.applicationsCount })}
        </AppText>
        <AppText variant="caption">
          {listing.applyBy
            ? t('Apply by {{date}}', { date: shortDate(listing.applyBy) })
            : t('Updated {{date}}', { date: shortDate(listing.updatedAt) })}
        </AppText>
      </View>
      {listing.status === 'REJECTED' && listing.rejectReason ? (
        <AppText style={{ color: colors.primary, fontSize: 13.5 }}>
          {t('Rejected: {{reason}}', { reason: listing.rejectReason })}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
