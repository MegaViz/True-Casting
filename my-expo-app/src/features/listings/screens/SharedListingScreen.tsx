import { useQuery } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { api, seg } from '@/api/client';
import type { PublicListing } from '@/api/types';
import { useSession } from '@/auth/session';
import {
  AppText,
  Button,
  Footer,
  Header,
  QueryView,
  RemoteAvatar,
  Screen,
  ScrollBody,
  Tag,
} from '@/components/ui';
import { setPendingListing } from '@/features/listings/utils/pendingLink';
import { colors, fonts } from '@/theme';

/** App link https://truecasting.in/l/<slug> → listing detail (signed-out: preview, sign in, return). */
export default function ListingLink() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t } = useTranslation();
  const status = useSession((s) => s.status);
  const accountType = useSession((s) => s.user?.accountType);
  const listing = useQuery({
    queryKey: ['public-listing', slug],
    queryFn: () =>
      api.get<PublicListing & { id: string }>(`/public/listings/${seg(slug ?? '')}`, {
        auth: false,
      }),
    enabled: Boolean(slug),
  });

  if (status === 'signedIn' && listing.data) {
    if (accountType === 'TALENT') return <Redirect href={`/listing/${listing.data.id}`} />;
    return <Redirect href="/company/dashboard" />;
  }

  return (
    <Screen>
      <Header title={t('Opportunity')} />
      <QueryView query={listing}>
        {(data) => (
          <>
            <ScrollBody contentContainerStyle={{ paddingTop: 12, gap: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <RemoteAvatar url={data.company.logoUrl} name={data.company.name} size={46} />
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontFamily: fonts.displaySemi, fontSize: 17 }}>
                    {data.company.name}
                  </AppText>
                  {data.company.verified ? (
                    <Tag label={t('Verified')} size="xs" style={{ marginTop: 4 }} />
                  ) : null}
                </View>
              </View>
              <AppText
                style={{
                  fontFamily: fonts.displayBold,
                  fontSize: 25,
                  lineHeight: 30,
                  color: colors.ink,
                }}>
                {data.title}
              </AppText>
              <AppText style={{ color: colors.textSecondary, fontSize: 14.5, lineHeight: 22 }}>
                {data.description}
              </AppText>
            </ScrollBody>
            <Footer>
              <Button
                label={t('Sign in to apply')}
                onPress={() => {
                  setPendingListing(data.id);
                  router.replace('/welcome');
                }}
              />
            </Footer>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
