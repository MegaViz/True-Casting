import { router } from 'expo-router';
import { Lock, Megaphone } from '@/components/icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useCompany, useCreateListing } from '@/api/company';
import type { ListingType } from '@/api/types';
import { HeroCard } from '@/components/onboarding/HeroCard';
import { CompanyArt, CastingArt, RoleCard } from '@/components/onboarding/RoleCard';
import { AppText, Button, Footer, Header, NoteBox, Screen, ScrollBody } from '@/components/ui';
import { colors } from '@/theme';

/** Post opportunity: Brand Collab or Casting Call (casting needs a verified company). */
export default function NewListing() {
  const { t } = useTranslation();
  const company = useCompany();
  const create = useCreateListing();
  const [type, setType] = useState<ListingType | null>(null);
  const verified = Boolean(company.data?.verified);

  return (
    <Screen>
      <Header title={t('Post opportunity')} />
      <ScrollBody contentContainerStyle={{ paddingTop: 8, gap: 16 }}>
        <HeroCard
          icon={Megaphone}
          eyebrow={t('New listing')}
          title={t('What are you posting?')}
          subtitle={t('Free to post. Our team reviews it within 24 hours.')}
        />
        <RoleCard
          single
          eyebrow={t('Influencer marketing')}
          title={t('Brand Collab')}
          body={t('Paid, barter, affiliate or reimbursement campaigns with creators.')}
          art={<CompanyArt />}
          selected={type === 'COLLAB'}
          onPress={() => setType('COLLAB')}
        />
        <View style={{ opacity: verified ? 1 : 0.55 }}>
          <RoleCard
            single
            eyebrow={verified ? t('Film, OTT and ads') : t('Verified companies only')}
            title={t('Casting Call')}
            body={t('Roles for actors, models, dancers and crew, with auditions.')}
            art={<CastingArt />}
            selected={type === 'CASTING'}
            onPress={() => verified && setType('CASTING')}
          />
        </View>
        {!verified ? (
          <NoteBox style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Lock size={18} color={colors.primaryDeep} />
            <AppText style={{ flex: 1, color: '#5B4A50' }}>
              {t('Casting calls unlock after business verification.')}
            </AppText>
            <Button
              label={t('Verify')}
              size="sm"
              fullWidth={false}
              onPress={() => router.push('/onboarding/company/verification')}
            />
          </NoteBox>
        ) : null}
      </ScrollBody>
      <Footer>
        <Button
          label={t('Continue')}
          arrow
          disabled={!type}
          loading={create.isPending}
          onPress={() =>
            type &&
            create.mutate(type, {
              onSuccess: (listing) => router.replace(`/company/listing/${listing.id}/edit`),
            })
          }
        />
      </Footer>
    </Screen>
  );
}
