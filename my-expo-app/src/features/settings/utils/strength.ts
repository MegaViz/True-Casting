import type { OwnTalentProfile } from '@/api/types';
import i18n from '@/i18n';

/** The first thing missing from the profile, or null when nothing is. */
export function nextProfileStep(
  profile: OwnTalentProfile,
  tracks: { creator: boolean; casting: boolean }
): string | null {
  if (!profile.profilePhoto) return i18n.t('add a profile photo');
  if (!profile.bio) return i18n.t('write a short bio');
  const reels = (profile.creator?.sampleReelUrls.length ?? 0) + profile.media.sampleReels.length;
  if (tracks.creator && reels === 0) return i18n.t('add sample reels');
  if (tracks.casting && profile.media.showreel.length === 0) return i18n.t('add an intro video');
  if (!profile.kycVerified && profile.kycStatus !== 'PENDING') return i18n.t('verify your ID');
  return null;
}
