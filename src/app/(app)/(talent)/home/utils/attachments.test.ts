import {
  castingAttachment,
  creatorAttachment,
} from "@/app/(app)/(talent)/home/utils/attachments";

const item = (position: number) => ({ position, media: {} as never });
const profile = (photos: number, showreel: boolean, urls = 0) => ({
  creator: {
    nicheCodes: [],
    rateCard: [{ deliverable: "IG_REEL" as const, pricePaise: 1 }],
    sampleReelUrls: Array.from({ length: urls }, (_, i) => `https://x/${i}`),
    audienceNotes: null,
  },
  media: {
    castingPhotos: Array.from({ length: photos }, (_, i) => item(i)),
    sampleReels: [],
    showreel: showreel ? [item(0)] : [],
    portfolio: [],
  },
});

test("attachment text matches the real profile", () => {
  expect(castingAttachment(profile(3, true))).toBe("3 photos and showreel");
  expect(castingAttachment(profile(1, false))).toBe("1 photo");
  expect(castingAttachment(profile(0, false))).toBe("Casting details");
  expect(creatorAttachment(profile(0, false, 2))).toBe(
    "Stats, rates and 2 sample reels",
  );
  expect(creatorAttachment(profile(0, false))).toBe("Stats and rates");
});
