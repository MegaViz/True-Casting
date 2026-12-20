import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { CatalogLookups } from '@/api/account';
import type { Catalog, TalentProfile } from '@/api/types';
import { CirclePlay, Clapperboard, ExternalLink, Lock, UserStar } from '@/components/icons';
import {
  AppText,
  EmptyState,
  FadeInView,
  ScalePressable,
  Segmented,
  Tag,
  mediaUrl,
} from '@/components/ui';
import { VideoPlayer } from '@/components/ui/VideoPlayer';
import { deliverableLabel } from '@/features/listings/present';
import { TRAVEL_SKILL, tracksFor } from '@/features/onboarding/talentSteps';
import { compactCount, duration, rupees } from '@/lib/format';
import { openUrl } from '@/lib/links';
import { daysSince, responseLabel, socialProfileUrl } from '@/lib/talentDisplay';
import { colors, fonts, gradients, radius, useScale } from '@/theme';
import { LinksEditor, LinksList } from '@/features/talent/ProfileLinks';
import { SectionCard } from '@/features/talent/SectionCard';

type Tab = 'creator' | 'casting';

function StatTiles({ items }: { items: { value: string; label: string }[] }) {
  return (
    <View style={styles.stats}>
      {items.map((s) => (
        <View key={s.label} style={styles.stat}>
          <AppText
            style={{
              fontFamily: fonts.displayBold,
              fontSize: 20,
              letterSpacing: -0.4,
              color: colors.ink,
            }}
            numberOfLines={1}
            adjustsFontSizeToFit>
            {s.value}
          </AppText>
          <AppText
            style={{
              color: colors.textMuted,
              fontFamily: fonts.medium,
              fontSize: 11.5,
              marginTop: 4,
            }}
            numberOfLines={1}>
            {s.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

export { SectionCard };

/**
 * Portfolio profile (Figma frames 30–31): hero, interests, Creator / Casting
 * tabs. Used for the talent's own profile and the company view.
 */
export function TalentProfileView({
  profile,
  catalog,
  lookups,
  footer,
  owner = false,
}: {
  profile: TalentProfile;
  catalog: Catalog | undefined;
  lookups: CatalogLookups;
  footer?: ReactNode;
  /** The talent's own profile: links are editable; companies see the locked view. */
  owner?: boolean;
}) {
  const { t } = useTranslation();
  const s = useScale();
  const tracks = tracksFor(profile.categoryCodes, catalog);
  const [tab, setTab] = useState<Tab>(tracks.creator || !tracks.casting ? 'creator' : 'casting');
  const photo = mediaUrl(profile.profilePhoto, 'w1280');
  const name = profile.stageName || profile.displayName;
  const instagram = profile.social.find((x) => x.platform === 'INSTAGRAM');
  const youtube = profile.social.find((x) => x.platform === 'YOUTUBE');
  const engagement = profile.social.find((x) => x.engagementRate != null)?.engagementRate;
  const selfReported = profile.social.some((x) => x.badge === 'self_reported');
  const showreel = profile.media.showreel[0]?.media;
  const showreelLength = duration(showreel?.durationMs);
  const reelLinks = profile.creator?.sampleReelUrls ?? [];
  const reelTitles = profile.creator?.sampleReelTitles ?? [];
  const rateUpdated = daysSince(profile.creator?.rateCardUpdatedAt ?? null);
  const reelMedia = profile.media.sampleReels.filter((r) => r.media?.url);

  return (
    <View style={{ gap: 14 }}>
      <FadeInView distance={10}>
        <View style={[styles.hero, { height: s(328) }]}>
          {photo ? (
            <Image
              source={{ uri: photo }}
              style={styles.heroImg}
              contentFit="cover"
              transition={240}
            />
          ) : (
            <LinearGradient colors={gradients.velvetCrimson} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient
            colors={[
              'rgba(22,18,28,0)',
              'rgba(22,18,28,0)',
              'rgba(22,18,28,0.18)',
              'rgba(22,18,28,0.46)',
              'rgba(22,18,28,0.72)',
              'rgba(22,18,28,0.88)',
            ]}
            locations={[0, 0.48, 0.6, 0.73, 0.86, 1]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={styles.heroBadges}>
            {tracks.creator ? (
              <View style={styles.heroIcon}>
                <UserStar size={19} color="#FFF" />
              </View>
            ) : null}
            {tracks.casting ? (
              <View style={styles.heroIcon}>
                <Clapperboard size={18} color="#FFF" />
              </View>
            ) : null}
          </View>
          <View style={styles.heroText}>
            <AppText style={styles.heroEyebrow}>{t('PORTFOLIO PROFILE')}</AppText>
            <AppText
              style={[styles.heroName, { fontSize: s(28), lineHeight: s(33) }]}
              numberOfLines={2}>
              {name}
            </AppText>
            <AppText style={{ color: '#FFF', fontSize: 13.5 }}>
              {[
                lookups.city(profile.cityId),
                profile.languageCodes.map(lookups.language).join(', '),
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
              {profile.matchPercent != null ? (
                <Tag
                  label={t('{{percent}}% match', { percent: profile.matchPercent })}
                  tone="glass"
                  size="xs"
                />
              ) : null}
              {responseLabel(profile.responseMinutes) ? (
                <Tag
                  label={t('Replies in {{time}}', { time: responseLabel(profile.responseMinutes) })}
                  tone="glass"
                  size="xs"
                />
              ) : null}
              {profile.kycVerified ? (
                <Tag label={t('ID Verified')} tone="spotlight" size="xs" />
              ) : null}
              {profile.social.length ? (
                <Tag
                  label={selfReported ? t('Self-reported stats') : t('Verified stats')}
                  tone="glass"
                  size="xs"
                />
              ) : null}
            </View>
          </View>
        </View>
      </FadeInView>

      {profile.interestCodes.length ? (
        <View style={styles.badges}>
          {profile.interestCodes.map((code) => (
            <Tag key={code} label={lookups.interest(code)} />
          ))}
        </View>
      ) : null}

      {tracks.creator && tracks.casting ? (
        <Segmented
          value={tab}
          onChange={setTab}
          height={44}
          options={[
            { value: 'creator', label: t('Creator') },
            { value: 'casting', label: t('Casting') },
          ]}
        />
      ) : null}

      {tab === 'creator' ? (
        profile.creator || profile.social.length ? (
          <>
            <StatTiles
              items={[
                { value: compactCount(instagram?.followers), label: 'Instagram' },
                { value: compactCount(youtube?.followers), label: 'YouTube' },
                { value: engagement != null ? `${engagement}%` : '—', label: t('Engagement') },
              ]}
            />
            {profile.creator?.nicheCodes.length ? (
              <SectionCard title={t('Primary niche')}>
                <View style={styles.wrap}>
                  {profile.creator.nicheCodes.map((code) => (
                    <Tag key={code} label={lookups.niche(code)} />
                  ))}
                </View>
              </SectionCard>
            ) : null}
            {profile.creator?.rateCard.length ? (
              <SectionCard title={t('Rate card')}>
                {rateUpdated !== null ? (
                  <AppText variant="caption" style={{ marginBottom: 8 }}>
                    {rateUpdated === 0
                      ? t('Updated today')
                      : t('Updated {{count}} days ago', { count: rateUpdated })}
                  </AppText>
                ) : null}
                <View style={styles.grid}>
                  {profile.creator.rateCard.map((r) => (
                    <View key={r.deliverable} style={styles.rate}>
                      <AppText style={{ fontSize: 14, fontFamily: fonts.medium }}>
                        {deliverableLabel(r.deliverable)}
                      </AppText>
                      <AppText style={styles.rateValue}>{rupees(r.pricePaise)}</AppText>
                      {r.note ? <AppText variant="caption">{r.note}</AppText> : null}
                    </View>
                  ))}
                </View>
              </SectionCard>
            ) : null}
            {reelLinks.length || reelMedia.length ? (
              <SectionCard title={t('Sample reels')}>
                <View style={styles.grid}>
                  {reelMedia.map((r) => (
                    <View key={r.position} style={styles.reelWrap}>
                      <VideoPlayer uri={r.media?.url ?? ''} height={150} />
                    </View>
                  ))}
                  {reelLinks.map((url, i) => (
                    <ScalePressable
                      key={url}
                      style={styles.reelWrap}
                      scaleTo={0.96}
                      accessibilityRole="link"
                      onPress={() => void openUrl(url)}>
                      <LinearGradient
                        colors={
                          i === 0
                            ? ['#E83249', '#8E1430', '#16121C']
                            : ['#3A0D1A', '#8E1430', '#D7263D']
                        }
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.reel}>
                        <CirclePlay size={30} color="#FFF" strokeWidth={1.6} />
                        <AppText style={styles.reelLabel} numberOfLines={1}>
                          {reelTitles[i] || url.replace(/^https?:\/\/(www\.)?/, '')}
                        </AppText>
                      </LinearGradient>
                    </ScalePressable>
                  ))}
                </View>
              </SectionCard>
            ) : null}
          </>
        ) : (
          <EmptyState title={t('No creator details yet')} />
        )
      ) : profile.casting ? (
        <>
          <StatTiles
            items={[
              {
                value: profile.casting.heightCm ? `${profile.casting.heightCm} cm` : '—',
                label: t('Height'),
              },
              {
                value:
                  profile.casting.screenAgeMin && profile.casting.screenAgeMax
                    ? `${profile.casting.screenAgeMin}–${profile.casting.screenAgeMax}`
                    : '—',
                label: t('Screen age'),
              },
              {
                value: profile.casting.bodyType ? lookups.bodyType(profile.casting.bodyType) : '—',
                label: t('Body type'),
              },
            ]}
          />
          {(profile.dayRatePaise ?? profile.casting.dayRatePaise) ? (
            <LinearGradient
              colors={gradients.primary}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.dayRate}>
              <AppText
                style={{ color: '#FFF', fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.6 }}>
                {t('DAY RATE')}
              </AppText>
              <View style={styles.dayRateRow}>
                <AppText style={{ color: '#FFF', fontFamily: fonts.displayBold, fontSize: 27 }}>
                  {rupees(profile.dayRatePaise ?? profile.casting.dayRatePaise)}
                </AppText>
                <AppText
                  style={{ color: 'rgba(255,255,255,0.9)', fontSize: 12.5, marginBottom: 4 }}>
                  {t('per shoot day')}
                </AppText>
              </View>
            </LinearGradient>
          ) : null}
          {profile.media.castingPhotos.length ? (
            <SectionCard title={t('Photos')}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {profile.media.castingPhotos.map((p) => (
                  <Image
                    key={p.position}
                    source={{ uri: mediaUrl(p.media, 'w720') ?? undefined }}
                    style={styles.photo}
                    contentFit="cover"
                    transition={200}
                  />
                ))}
              </View>
            </SectionCard>
          ) : null}
          {showreel?.url ? (
            <SectionCard
              title={
                showreelLength
                  ? t('Showreel · {{length}}', { length: showreelLength })
                  : t('Showreel')
              }>
              <VideoPlayer uri={showreel.url} height={180} />
            </SectionCard>
          ) : profile.casting.showreelUrl ? (
            <SectionCard title={t('Showreel')}>
              <Pressable
                accessibilityRole="link"
                onPress={() => void openUrl(profile.casting?.showreelUrl ?? '')}
                style={styles.linkRow}>
                <CirclePlay size={22} color={colors.text} strokeWidth={1.6} />
                <AppText style={{ flex: 1 }} numberOfLines={1}>
                  {profile.casting.showreelUrl.replace(/^https?:\/\/(www\.)?/, '')}
                </AppText>
                <ExternalLink size={16} color={colors.textMuted} />
              </Pressable>
            </SectionCard>
          ) : null}
          {profile.casting.sceneComfortCodes.length || profile.casting.skills.length ? (
            <SectionCard title={t('Scene comfort')}>
              <View style={styles.wrap}>
                {profile.casting.sceneComfortCodes.map((code) => (
                  <Tag key={code} label={lookups.scene(code)} />
                ))}
                {profile.casting.skills.map((skill) => (
                  <Tag
                    key={skill}
                    label={skill === TRAVEL_SKILL ? t(TRAVEL_SKILL) : skill}
                    tone="outline"
                  />
                ))}
              </View>
            </SectionCard>
          ) : null}
        </>
      ) : (
        <EmptyState title={t('No casting details yet')} />
      )}
      {!owner && profile.social.length ? (
        <SectionCard title={t('Social profiles')}>
          <View style={{ gap: 10 }}>
            {profile.social.map((account) => (
              <View key={account.platform} style={styles.linkRow}>
                <View style={{ flex: 1 }}>
                  <AppText style={{ fontFamily: fonts.semibold }}>
                    {account.platform === 'INSTAGRAM'
                      ? 'Instagram'
                      : account.platform === 'YOUTUBE'
                        ? 'YouTube'
                        : 'Facebook'}
                    {account.handle ? ` · @${account.handle}` : ''}
                  </AppText>
                  <AppText variant="caption">
                    {[
                      t('{{count}} followers', { count: account.followers }),
                      account.engagementRate != null
                        ? t('{{rate}}% engagement', { rate: account.engagementRate })
                        : null,
                      account.badge === 'verified' ? t('Verified stats') : t('Self-reported'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                </View>
                {account.handle ? (
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={t('Open profile')}
                    hitSlop={10}
                    onPress={() =>
                      void openUrl(
                        socialProfileUrl(account.platform, account.handle ?? '', account.profileUrl)
                      )
                    }>
                    <ExternalLink size={18} color={colors.text} />
                  </Pressable>
                ) : (
                  <Lock size={16} color={colors.textMuted} />
                )}
              </View>
            ))}
            {profile.socialLocked ? (
              <AppText variant="caption">{t('Unlock a chat to see handles and links.')}</AppText>
            ) : null}
          </View>
        </SectionCard>
      ) : null}
      {owner ? (
        <>
          <LinksEditor kind="PORTFOLIO" links={profile.links} />
          {tracks.creator ? <LinksEditor kind="PAST_BRAND" links={profile.links} /> : null}
        </>
      ) : (
        <LinksList links={profile.links} />
      )}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: colors.ink,
    borderWidth: 1,
    borderColor: 'rgba(22,18,28,0.08)',
  },
  heroImg: { position: 'absolute', width: '100%', height: '135%', top: 0 },
  heroBadges: { position: 'absolute', top: 14, right: 14, flexDirection: 'row', gap: 8 },
  heroIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(22,18,28,0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: { position: 'absolute', left: 20, right: 16, bottom: 20 },
  heroEyebrow: {
    color: 'rgba(255,255,255,0.78)',
    fontFamily: fonts.bold,
    fontSize: 10.5,
    letterSpacing: 1.4,
  },
  heroName: { color: '#FFF', fontFamily: fonts.displayBold, letterSpacing: -0.5, marginTop: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 15,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rate: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: colors.beigeSoft,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 13,
    minHeight: 74,
  },
  rateValue: {
    color: colors.primary,
    fontFamily: fonts.displayBold,
    fontSize: 17.5,
    marginTop: 10,
  },
  reelWrap: { flexGrow: 1, flexBasis: '45%' },
  reel: { height: 126, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  reelLabel: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    color: '#FFF',
    fontFamily: fonts.semibold,
    fontSize: 11.5,
  },
  dayRate: {
    backgroundColor: colors.primary,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  dayRateRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  photo: { flex: 1, height: 120, borderRadius: 12, backgroundColor: colors.beige },
});
