import { router, useLocalSearchParams } from 'expo-router';
import { Share2, UsersRound } from '@/components/icons';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';

import { catalogLookups, useCatalog, useMe } from '@/api/account';
import { useApplicants, useListingAction, useOwnListing } from '@/api/company';
import type { Listing } from '@/api/types';
import {
  AppText,
  Button,
  Card,
  Footer,
  Header,
  IconButton,
  NoteBox,
  QueryView,
  Screen,
  ScrollBody,
  StatusBadge,
  Tag,
} from '@/components/ui';
import { ListingBody } from '@/features/listings/ListingBody';
import { shareListing } from '@/features/listings/share';
import { openWebPage } from '@/lib/links';
import { colors, fonts } from '@/theme';

/** Company listing: status, lifecycle actions, applicants entry (§R4). */
export default function OwnListing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useOwnListing(id);
  const { t } = useTranslation();
  return (
    <Screen>
      {!query.data ? <Header title={t('Listing')} /> : null}
      <QueryView query={query}>{(listing) => <Manage listing={listing} />}</QueryView>
    </Screen>
  );
}

function Manage({ listing }: { listing: Listing }) {
  const { t } = useTranslation();
  const catalog = useCatalog();
  const lookups = useMemo(() => catalogLookups(catalog.data), [catalog.data]);
  const close = useListingAction(listing.id, 'close');
  const complete = useListingAction(listing.id, 'complete');
  const revise = useListingAction(listing.id, 'revise');
  const owner = useMe().data?.companyRole !== 'MEMBER';
  const counts = useApplicants(listing.id, {}, { enabled: listing.status !== 'DRAFT' }).firstPage
    ?.counts;
  const applicantCount = counts
    ? Object.entries(counts).reduce((n, [s, c]) => (s === 'WITHDRAWN' ? n : n + c), 0)
    : undefined;
  const editable = listing.status === 'DRAFT' || listing.status === 'REJECTED';
  const live = listing.status === 'LIVE';

  const confirm = (title: string, body: string, run: () => void) =>
    Alert.alert(title, body, [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Confirm'), onPress: run },
    ]);

  return (
    <>
      <Header
        title={listing.type === 'CASTING' ? t('Casting Call') : t('Brand Collab')}
        right={
          live ? (
            <IconButton label={t('Share listing')} onPress={() => void shareListing(listing)}>
              <Share2 size={22} color={colors.text} />
            </IconButton>
          ) : undefined
        }
      />
      <ScrollBody contentContainerStyle={{ paddingTop: 12, gap: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <StatusBadge status={listing.status} size="md" />
          {listing.previouslyPublished && listing.status === 'DRAFT' ? (
            <Tag label={t('Editing, not visible')} />
          ) : null}
          {listing.boosted?.isBoosted ? <Tag label={t('Top of search')} /> : null}
          {listing.featured.isFeatured ? <Tag label={t('Featured')} /> : null}
        </View>
        {listing.status === 'REJECTED' && listing.rejectReason ? (
          <NoteBox>
            <AppText style={{ fontFamily: fonts.semibold, color: '#5B4A50' }}>
              {t('Rejected by the review team')}
            </AppText>
            <AppText style={{ color: '#5B4A50', marginTop: 6, lineHeight: 21 }}>
              {listing.rejectReason}
            </AppText>
          </NoteBox>
        ) : null}
        {listing.status === 'UNDER_REVIEW' ? (
          <NoteBox tone="beige">
            <AppText style={{ color: colors.textSecondary, lineHeight: 21 }}>
              {t(
                'Under review. We usually approve within 24 hours and notify you when it goes live.'
              )}
            </AppText>
          </NoteBox>
        ) : null}
        {listing.status !== 'DRAFT' || listing.previouslyPublished ? (
          <Card
            onPress={() => router.push(`/company/listing/${listing.id}/applicants`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <UsersRound size={24} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <AppText style={{ fontFamily: fonts.semibold, fontSize: 16 }}>
                {applicantCount === undefined
                  ? t('View applicants')
                  : applicantCount === 1
                    ? t('View 1 applicant')
                    : t('View {{count}} applicants', { count: applicantCount })}
              </AppText>
              <AppText variant="small">{t('Review, shortlist, negotiate and select')}</AppText>
            </View>
          </Card>
        ) : null}
        <ListingBody listing={listing} lookups={lookups} />
      </ScrollBody>
      <Footer style={{ gap: 10 }}>
        {live ? (
          <Button
            label={t('Edit live post')}
            variant="outline"
            loading={revise.isPending}
            onPress={() =>
              confirm(
                t('Edit live post?'),
                t(
                  'Editing takes this post offline until our team approves the changes. Your applicants and chats stay.'
                ),
                () =>
                  revise.mutate(undefined, {
                    onSuccess: () => router.push(`/company/listing/${listing.id}/edit`),
                  })
              )
            }
          />
        ) : null}
        {live && owner && listing.promotionChoice ? (
          <Button
            label={t('Complete promotion payment on the website')}
            variant="outline"
            onPress={() => void openWebPage(`company/listings/${listing.id}`)}
          />
        ) : null}
        {editable ? (
          <Button
            label={listing.status === 'REJECTED' ? t('Edit and resubmit') : t('Continue editing')}
            arrow
            onPress={() => router.push(`/company/listing/${listing.id}/edit`)}
          />
        ) : null}
        {live ? (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Button
              label={t('Close')}
              variant="outline"
              style={{ flex: 1 }}
              loading={close.isPending}
              onPress={() =>
                confirm(
                  t('Close this listing?'),
                  t('It stops accepting applications. Existing applicants stay.'),
                  () => close.mutate()
                )
              }
            />
            <Button
              label={t('Mark completed')}
              style={{ flex: 1.4 }}
              loading={complete.isPending}
              onPress={() =>
                confirm(t('Mark as completed?'), t('Use this when the work is done.'), () =>
                  complete.mutate()
                )
              }
            />
          </View>
        ) : null}
        {listing.status === 'CLOSED' ? (
          <Button
            label={t('Mark completed')}
            loading={complete.isPending}
            onPress={() =>
              confirm(t('Mark as completed?'), t('Use this when the work is done.'), () =>
                complete.mutate()
              )
            }
          />
        ) : null}
      </Footer>
    </>
  );
}
