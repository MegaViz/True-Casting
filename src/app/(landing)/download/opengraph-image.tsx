import { createSpotlightOgImage, ogSize } from "@/app/(landing)/utils/og-image";

export const size = ogSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSpotlightOgImage({
    eyebrow: "Get the app",
    title: "Your casting desk,",
    highlight: "in your pocket.",
  });
}
