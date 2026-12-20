import { createSpotlightOgImage, ogSize } from "@/lib/seo/og-image";

export const size = ogSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSpotlightOgImage({
    eyebrow: "Casting Calls",
    title: "Real roles. Verified teams.",
    highlight: "Audition from your phone.",
  });
}
