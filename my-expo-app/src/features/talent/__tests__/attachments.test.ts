import { castingAttachment, creatorAttachment } from '@/features/talent/attachments';

const item = (position: number) => ({ position, media: { id: `${position}` } as never });
const profile = (photos: number, showreel: boolean, reels = 0, urls = 0) => ({
  creator: {
    nicheCodes: [],
    rateCard: [{ deliverable: 'IG_REEL' as const, pricePaise: 1 }],
    sampleReelUrls: Array.from({ length: urls }, (_, i) => `https://x/${i}`),
    sampleReelTitles: [],
    rateCardUpdatedAt: null,
    audienceNotes: null,
  },
  media: {
    castingPhotos: Array.from({ length: photos }, (_, i) => item(i)),
    sampleReels: Array.from({ length: reels }, (_, i) => item(i)),
    showreel: showreel ? [item(0)] : [],
    portfolio: [],
  },
});

describe('attachment text', () => {
  it('counts photos and names the showreel only when there is one', () => {
    expect(castingAttachment(profile(3, true))).toBe('3 photos and showreel');
    expect(castingAttachment(profile(3, false))).toBe('3 photos');
    expect(castingAttachment(profile(1, false))).toBe('1 photo');
    expect(castingAttachment(profile(0, true))).toBe('showreel');
    expect(castingAttachment(profile(0, false))).toBe('Casting details');
  });

  it('counts uploaded and linked sample reels together', () => {
    expect(creatorAttachment(profile(0, false, 1, 1))).toBe('Stats, rates and 2 sample reels');
    expect(creatorAttachment(profile(0, false, 0, 1))).toBe('Stats, rates and 1 sample reel');
    expect(creatorAttachment(profile(0, false))).toBe('Stats and rates');
  });
});
