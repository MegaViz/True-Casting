import { useQuery } from '@tanstack/react-query';
import { Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { catalogLookups, useCatalog } from '@/api/account';
import { api, seg } from '@/api/client';
import type { PublicCompany, PublicProfile, PublicTalent } from '@/api/types';
import { useSession } from '@/auth/session';
import {
  AppText,
  Button,
  Footer,
  Header,
  MediaTile,
  QueryView,
  RemoteAvatar,
  Screen,
  ScrollBody,
  Tag,
} from '@/components/ui';
import { colors, fonts, radius } from '@/theme';
import { shareProfile } from '@/features/profiles/share';

function TalentBody({ talent }: { talent: PublicTalent }) {
  const { t } = useTranslation();
  const look = catalogLookups(useCatalog().data);
  const name = talent.stageName?.trim() || talent.displayName;
  const photos = [...talent.media.castingPhotos, ...talent.media.portfolio]
    .map((slot) => slot.media)
    .filter(Boolean);
  const facts = [
    look.city(talent.cityId),
    talent.categoryCodes.map(look.category).join(', '),
    talent.languageCodes.map(look.language).join(', '),
  ].filter(Boolean);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <RemoteAvatar media={talent.profilePhoto} name={name} size={64} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontFamily: fonts.displayBold, fontSize: 22, color: colors.ink }}>
            {name}
          </AppText>
          <AppText style={{ color: colors.textSecondary }}>@{talent.handle}</AppText>
          {talent.kycVerified ? (
            <Tag label={t('ID verified')} size="xs" style={{ marginTop: 4 }} />
          ) : null}
        </View>
      </View>
      {facts.map((fact) => (
        <AppText key={fact} style={{ color: colors.textSecondary }}>
          {fact}
        </AppText>
      ))}
      {talent.bio ? (
        <AppText style={{ fontSize: 14.5, lineHeight: 22 }}>{talent.bio}</AppText>
      ) : null}
      {photos.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {photos.map((media, index) => (
            <MediaTile
              key={media?.id ?? index}
              media={media}
              height={160}
              style={{ width: '48%', borderRadius: radius.md }}
            />
          ))}
        </View>
      ) : null}
    </>
  );
}

function CompanyBody({ company }: { company: PublicCompany }) {
  const { t } = useTranslation();
  const look = catalogLookups(useCatalog().data);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <RemoteAvatar url={company.logoUrl} name={company.name} size={64} />
        <View style={{ flex: 1 }}>
          <AppText style={{ fontFamily: fonts.displayBold, fontSize: 22, color: colors.ink }}>
            {company.name}
          </AppText>
          <AppText style={{ color: colors.textSecondary }}>
            {[look.city(company.cityId), `/c/${company.handle}`].filter(Boolean).join(' · ')}
          </AppText>
          {company.verified ? (
            <Tag label={t('Verified')} size="xs" style={{ marginTop: 4 }} />
          ) : null}
        </View>
      </View>
      {company.about ? (
        <AppText style={{ fontSize: 14.5, lineHeight: 22 }}>{company.about}</AppText>
      ) : null}
      <AppText style={{ fontFamily: fonts.displaySemi, fontSize: 17 }}>
        {t('Open opportunities')}
      </AppText>
      {company.listings.length === 0 ? (
        <AppText style={{ color: colors.textSecondary }}>
          {t('No open listings right now.')}
        </AppText>
      ) : (
        company.listings.map((listing) => (
          <Pressable
            key={listing.slug}
            accessibilityRole="link"
            onPress={() => router.push(`/l/${listing.slug}`)}
            style={{
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: radius.md,
              padding: 14,
              backgroundColor: colors.surface,
            }}>
            <AppText style={{ fontFamily: fonts.semibold }}>{listing.title}</AppText>
            <AppText style={{ color: colors.textSecondary, fontSize: 13 }}>
              {listing.type === 'COLLAB' ? t('Brand Collab') : t('Casting Call')}
            </AppText>
          </Pressable>
        ))
      )}
    </>
  );
}

/**
 * App link https://<domain>/@handle or /c/<handle>. Signed-in companies get
 * the full talent view; everyone else sees the public profile.
 */
export function PublicProfileScreen({
  kind,
  handle,
}: {
  kind: 'talent' | 'company';
  handle: string | undefined;
}) {
  const { t } = useTranslation();
  const status = useSession((s) => s.status);
  const accountType = useSession((s) => s.user?.accountType);
  const profile = useQuery({
    queryKey: ['public-profile', handle],
    queryFn: () => api.get<PublicProfile>(`/public/profiles/${seg(handle ?? '')}`, { auth: false }),
    enabled: Boolean(handle),
  });
  const data = profile.data;

  if (data && (data.status === 'moved' || data.type !== kind || data.handle !== handle))
    return (
      // Typed routes list /u and /c only after the dev server regenerates them.
      <Redirect href={data.type === 'talent' ? `/u/${data.handle}` : `/c/${data.handle}`} />
    );
  if (data?.type === 'talent' && status === 'signedIn' && accountType === 'COMPANY')
    return <Redirect href={`/company/talent/${data.talent.id}`} />;

  return (
    <Screen>
      <Header title={kind === 'talent' ? t('Profile') : t('Company')} />
      <QueryView query={profile}>
        {(live) =>
          live.status === 'live' ? (
            <>
              <ScrollBody contentContainerStyle={{ paddingTop: 12, gap: 14 }}>
                {live.type === 'talent' ? (
                  <TalentBody talent={live.talent} />
                ) : (
                  <CompanyBody company={live.company} />
                )}
              </ScrollBody>
              <Footer>
                {status === 'signedIn' ? (
                  <Button
                    label={t('Share profile')}
                    variant="outline"
                    onPress={() => void shareProfile(live.type, live.handle)}
                  />
                ) : (
                  <Button
                    label={t('Join True Casting')}
                    onPress={() => router.replace('/welcome')}
                  />
                )}
              </Footer>
            </>
          ) : null
        }
      </QueryView>
    </Screen>
  );
}
