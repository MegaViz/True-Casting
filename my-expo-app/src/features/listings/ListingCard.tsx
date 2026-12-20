import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { CatalogLookups } from '@/api/account';
import type { Listing } from '@/api/types';
import { ArrowRight, BadgeCheck, Sparkles } from '@/components/icons';
import { AppText, RemoteAvatar, ScalePressable, Tag } from '@/components/ui';
import { colors, fonts, gradients } from '@/theme';
import { cardChips, cardTag, companyBadge, moneyOf } from '@/features/listings/present';

/** Feed card: featured dark Velvet Night card with Spotlight accent; light cards on Pure Paper. */
export function ListingCard({
  listing,
  dark,
  lookups,
  onOpen,
  onApply,
}: {
  listing: Listing;
  dark?: boolean;
  lookups: CatalogLookups;
  onOpen: () => void;
  onApply: () => void;
}) {
  const { t } = useTranslation();
  const fg = dark ? '#FFF' : colors.ink;
  const money = moneyOf(listing);
  const badge = companyBadge(listing);

  return (
    <ScalePressable
      onPress={onOpen}
      scaleTo={0.985}
      accessibilityRole="button"
      accessibilityLabel={`${listing.title}, ${listing.company.name}`}
      style={styles.cardWrap}>
      {dark ? (
        <LinearGradient
          colors={gradients.velvetCrimson}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {dark ? <View style={styles.ring} pointerEvents="none" /> : null}
      <View style={[styles.card, dark ? styles.darkInner : styles.lightInner]}>
        <View style={styles.head}>
          <RemoteAvatar
            url={listing.company.logoUrl}
            name={listing.company.name}
            size={dark ? 40 : 42}
            style={
              dark
                ? {
                    backgroundColor: colors.inkMuted,
                    borderWidth: 1,
                    borderColor: 'rgba(255,255,255,0.14)',
                  }
                : undefined
            }
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <AppText
                style={{ fontSize: 14.5, fontFamily: fonts.semibold, color: fg, flexShrink: 1 }}
                numberOfLines={2}>
                {listing.company.name}
              </AppText>
              {listing.company.clientBadge ? (
                <BadgeCheck
                  size={14}
                  color={dark ? colors.spotlight : colors.status.selected.text}
                />
              ) : null}
            </View>
            {badge ? (
              <AppText
                style={{
                  fontSize: 12,
                  color: dark ? colors.textOnDarkMuted : colors.textMuted,
                  marginTop: 2,
                }}>
                {badge}
              </AppText>
            ) : null}
          </View>
          <Tag
            label={cardTag(listing, lookups)}
            tone={dark ? 'glass' : 'brand'}
            size="xs"
            style={{ flexShrink: 0, alignSelf: 'flex-start', marginTop: 2 }}
          />
        </View>

        <AppText style={[styles.title, { color: fg }]} numberOfLines={3}>
          {listing.title}
        </AppText>

        <View style={styles.chips}>
          {listing.company.clientBadge ? (
            <Tag label={t('Verified Client')} tone={dark ? 'spotlight' : 'selected'} size="sm" />
          ) : null}
          {listing.matchPercent != null ? (
            <Tag
              label={t('{{percent}}% interest match', { percent: listing.matchPercent })}
              tone={dark ? 'brand' : 'spotlight'}
              size="sm"
            />
          ) : null}
          {listing.boosted?.isBoosted ? (
            <Tag label={t('Top of search')} tone="spotlight" size="sm" />
          ) : null}
          {cardChips(listing, lookups).map((chip) => (
            <Tag
              key={chip}
              label={chip}
              tone={dark ? 'darkOutline' : 'outline'}
              size="sm"
              style={{ borderRadius: 8 }}
            />
          ))}
        </View>

        <View
          style={[
            styles.foot,
            { borderTopColor: dark ? 'rgba(255,255,255,0.12)' : colors.divider },
          ]}>
          <View style={{ flex: 1 }}>
            <AppText
              style={[styles.moneyLabel, { color: dark ? colors.spotlight : colors.textMuted }]}>
              {money.label.toUpperCase()}
            </AppText>
            <AppText
              style={{
                fontSize: 18,
                fontFamily: fonts.displayBold,
                color: fg,
                marginTop: 2,
                letterSpacing: -0.2,
              }}>
              {money.value}
            </AppText>
          </View>
          {dark ? (
            <ScalePressable
              accessibilityRole="button"
              onPress={onApply}
              scaleTo={0.94}
              style={styles.applyWrap}>
              <LinearGradient
                colors={gradients.primary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.apply}>
                <Sparkles size={14} color="#FFF" />
                <AppText style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: 14 }}>
                  {t('Apply')}
                </AppText>
              </LinearGradient>
            </ScalePressable>
          ) : (
            <ScalePressable
              accessibilityRole="button"
              onPress={onOpen}
              scaleTo={0.94}
              style={styles.view}>
              <AppText style={{ fontFamily: fonts.semibold, fontSize: 13.5, color: colors.ink }}>
                {t('View')}
              </AppText>
              <ArrowRight size={14} color={colors.ink} strokeWidth={2.2} />
            </ScalePressable>
          )}
        </View>
      </View>
    </ScalePressable>
  );
}

const styles = StyleSheet.create({
  cardWrap: { borderRadius: 22, overflow: 'hidden' },
  card: { padding: 17 },
  darkInner: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 22,
  },
  lightInner: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
  },
  ring: {
    position: 'absolute',
    right: -48,
    top: -54,
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 22,
    borderColor: 'rgba(215,38,61,0.16)',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  title: {
    fontFamily: fonts.displaySemi,
    fontSize: 19.5,
    lineHeight: 25,
    letterSpacing: -0.3,
    marginTop: 14,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  foot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    marginTop: 16,
    paddingTop: 14,
  },
  moneyLabel: { fontSize: 10.5, fontFamily: fonts.bold, letterSpacing: 1.1 },
  applyWrap: { borderRadius: 12, overflow: 'hidden' },
  apply: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    height: 42,
    borderRadius: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.24)',
  },
  view: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.beigeSoft,
    borderRadius: 12,
    paddingHorizontal: 15,
    height: 40,
  },
});
