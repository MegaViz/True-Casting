import { createSpotlightOgImage, ogSize } from "@/app/(landing)/utils/og-image";

export const size = ogSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSpotlightOgImage({
    eyebrow: "Pricing",
    title: "Free to start.",
    highlight: "Pay only to talk.",
  });
}
