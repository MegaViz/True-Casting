import { createSpotlightOgImage, ogSize } from "@/app/(landing)/utils/og-image";

export const size = ogSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSpotlightOgImage({
    eyebrow: "FAQ",
    title: "How can we help?",
    highlight: "Straight answers for talent and companies.",
  });
}
