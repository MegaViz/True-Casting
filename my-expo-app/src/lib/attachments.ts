import type { TalentProfile } from '@/api/types';
import i18n from '@/i18n';

type Attached = Pick<TalentProfile, 'creator' | 'media'>;

const list = (parts: string[]) =>
  parts.length > 1
    ? i18n.t('{{first}} and {{last}}', {
        first: parts.slice(0, -1).join(', '),
        last: parts[parts.length - 1],
      })
    : (parts[0] ?? '');

/** What the company really receives with a casting application. */
export function castingAttachment(profile: Attached): string {
  const photos = profile.media.castingPhotos.filter((p) => p.media).length;
  const parts = [
    photos === 1 ? i18n.t('1 photo') : '',
    photos > 1 ? i18n.t('{{count}} photos', { count: photos }) : '',
    profile.media.showreel.some((r) => r.media) ? i18n.t('showreel') : '',
  ].filter(Boolean);
  return list(parts) || i18n.t('Casting details');
}

/** What the company really receives with a brand collab application. */
export function creatorAttachment(profile: Attached): string {
  const reels =
    (profile.creator?.sampleReelUrls.length ?? 0) +
    profile.media.sampleReels.filter((r) => r.media).length;
  return list(
    [
      i18n.t('Stats'),
      profile.creator?.rateCard.length ? i18n.t('rates') : '',
      reels === 1 ? i18n.t('1 sample reel') : '',
      reels > 1 ? i18n.t('{{count}} sample reels', { count: reels }) : '',
    ].filter(Boolean)
  );
}
