import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { CatalogLookups } from '@/api/account';
import { PROJECT_TYPES, type Listing, type ListingDetail } from '@/api/types';
import { AppText, Card, FadeInView, NoteBox, RemoteAvatar, Tag } from '@/components/ui';
import { compactCount, dateRange, shortDate } from '@/lib/format';
import { colors, fonts, useScale } from '@/theme';
import { DetailFields } from '@/features/listings/DetailFields';
import {
  ageRange,
  cityNames,
  companyBadge,
  deliverablesSummary,
  genderLabel,
  moneyOf,
  payTypeLabel,
  rolePay,
} from '@/features/listings/present';

/** Listing content shared by the talent detail page and the company's own view. */
export function ListingBody({
  listing,
  lookups,
}: {
  listing: Listing | ListingDetail;
  lookups: CatalogLookups;
}) {
  const { t } = useTranslation();
  const s = useScale();
  const collab = listing.type === 'COLLAB';
  const money = moneyOf(listing);
  const badge = companyBadge(listing);
  const disclosureTexts = 'disclosureTexts' in listing ? listing.disclosureTexts : null;
  const category = listing.categoryCodes.map(lookups.category).join(', ');
  const projectType = PROJECT_TYPES.find((item) => item.value === listing.projectType);
  const { followerMin, followerMax } = listing.requirements;
  const followerRange =
    followerMin && followerMax
      ? `${compactCount(followerMin)}–${compactCount(followerMax)}`
      : followerMin
        ? t('{{count}}+', { count: compactCount(followerMin) })
        : followerMax
          ? t('Up to {{count}}', { count: compactCount(followerMax) })
          : '';

  const fields = collab
    ? [
        { label: t('Pay type'), value: payTypeLabel(listing) },
        { label: t('Deliverables'), value: deliverablesSummary(listing.deliverables) },
        { label: money.label, value: money.full },
        {
          label: t('Platforms'),
          value: listing.platforms
            .map((p) => (p === 'YOUTUBE' ? 'YouTube' : p[0] + p.slice(1).toLowerCase()))
            .join(', '),
        },
        {
          label: t('Follower range'),
          value: followerRange,
        },
        { label: t('Niche'), value: listing.requirements.nicheCodes.map(lookups.niche).join(', ') },
        { label: t('City'), value: cityNames(listing, lookups) },
        { label: t('Language'), value: listing.languageCodes.map(lookups.language).join(', ') },
        { label: t('Campaign dates'), value: dateRange(listing.shoot.start, listing.shoot.end) },
        { label: t('Apply by'), value: shortDate(listing.applyBy) },
      ]
    : [
        { label: t('Project type'), value: projectType ? t(projectType.label) : '' },
        { label: money.label, value: money.full },
        { label: t('Shoot dates'), value: dateRange(listing.shoot.start, listing.shoot.end) },
        { label: t('City'), value: cityNames(listing, lookups) },
        { label: t('Language'), value: listing.languageCodes.map(lookups.language).join(', ') },
        { label: t('Location'), value: listing.shoot.location ?? '' },
        { label: t('Apply by'), value: shortDate(listing.applyBy) },
      ];

  return (
    <View>
      <FadeInView distance={8}>
        <View style={styles.brandRow}>
          <RemoteAvatar url={listing.company.logoUrl} name={listing.company.name} size={48} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <AppText style={styles.org} numberOfLines={2}>
              {listing.company.name}
            </AppText>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              {badge ? <Tag label={badge} size="xs" /> : null}
              {listing.company.clientBadge ? (
                <Tag label={t('Verified Client')} tone="spotlight" size="xs" />
              ) : null}
            </View>
          </View>
        </View>
        <AppText style={[styles.title, { fontSize: s(26), lineHeight: s(31) }]}>
          {listing.title}
        </AppText>
        {category ? (
          <AppText style={styles.sub}>
            {listing.company.name} · {category}
          </AppText>
        ) : null}
      </FadeInView>

      <FadeInView delay={70} distance={8} style={{ marginTop: 22 }}>
        <DetailFields fields={fields} />
      </FadeInView>

      {!collab && listing.roles.length ? (
        <>
          <AppText style={styles.section}>{t('Roles')}</AppText>
          <View style={{ gap: 12, marginTop: 14 }}>
            {listing.roles.map((role) => (
              <Card key={role.id} style={{ gap: 6 }}>
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <AppText style={{ fontFamily: fonts.semibold, fontSize: 17, flexShrink: 1 }}>
                    {role.title}
                  </AppText>
                  {role.isChildRole ? <Tag label={t('Child role')} tone="pending" /> : null}
                  {role.auditionRequired ? (
                    <Tag label={t('Audition required')} tone="shortlisted" />
                  ) : null}
                </View>
                <AppText variant="small">
                  {[genderLabel(role.gender), ageRange(role.ageMin, role.ageMax), rolePay(role)]
                    .filter(Boolean)
                    .join(' · ')}
                </AppText>
                {role.description ? (
                  <AppText style={{ color: colors.textSecondary, fontSize: 15, lineHeight: 22 }}>
                    {role.description}
                  </AppText>
                ) : null}
                {role.auditionInstructions ? (
                  <AppText variant="small" style={{ marginTop: 4 }}>
                    {t('Audition: {{text}}', { text: role.auditionInstructions })}
                  </AppText>
                ) : null}
              </Card>
            ))}
          </View>
        </>
      ) : null}

      <AppText style={styles.section}>{t('Full brief')}</AppText>
      <AppText style={styles.brief}>{listing.description}</AppText>

      {collab && listing.disclosures.adDisclosureRequired ? (
        <NoteBox style={styles.disclosure}>
          <AppText style={styles.discTitle}>{t('#ad disclosure')}</AppText>
          {listing.disclosures.adText ? (
            <AppText style={styles.discBody}>{listing.disclosures.adText}</AppText>
          ) : null}
          <AppText style={styles.discBody}>
            {disclosureTexts?.ad?.text ??
              t(
                'Approved content must clearly include #ad and follow ASCI influencer advertising guidelines.'
              )}
          </AppText>
        </NoteBox>
      ) : null}

      {!collab &&
      (listing.disclosures.sceneCodes.length || listing.disclosures.contentDisclosure) ? (
        <NoteBox style={styles.disclosure}>
          <AppText style={styles.discTitle}>{t('Scene and content disclosure')}</AppText>
          {listing.disclosures.sceneCodes.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {listing.disclosures.sceneCodes.map((code) => (
                <Tag key={code} label={lookups.scene(code)} tone="outline" />
              ))}
            </View>
          ) : null}
          {listing.disclosures.contentDisclosure ? (
            <AppText style={styles.discBody}>{listing.disclosures.contentDisclosure}</AppText>
          ) : null}
          {disclosureTexts?.scene ? (
            <AppText style={styles.discBody}>{disclosureTexts.scene.text}</AppText>
          ) : null}
        </NoteBox>
      ) : null}

      {listing.hasChildRoles ? (
        <NoteBox tone="beige" style={styles.disclosure}>
          <AppText style={[styles.discTitle, { color: colors.ink }]}>
            {t('Guardian on set')}
          </AppText>
          <AppText style={[styles.discBody, { color: colors.textSecondary }]}>
            {disclosureTexts?.guardianNotice?.text ??
              t('A parent or legal guardian must accompany the child on set at all times.')}
          </AppText>
        </NoteBox>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  org: { fontFamily: fonts.displaySemi, fontSize: 17.5, letterSpacing: -0.2 },
  title: { fontFamily: fonts.displayBold, letterSpacing: -0.5, color: colors.ink, marginTop: 16 },
  sub: { fontSize: 14, color: colors.textSecondary, marginTop: 6 },
  section: { fontFamily: fonts.displaySemi, fontSize: 17.5, marginTop: 24, color: colors.ink },
  brief: { color: colors.textSecondary, fontSize: 14.5, lineHeight: 22.5, marginTop: 8 },
  disclosure: { marginTop: 16, padding: 16 },
  discTitle: { fontSize: 14.5, color: '#5B4A50', fontFamily: fonts.semibold },
  discBody: { fontSize: 13.5, lineHeight: 20, color: '#5B4A50', marginTop: 6 },
});
