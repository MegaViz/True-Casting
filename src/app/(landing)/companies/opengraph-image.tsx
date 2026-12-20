import { createSpotlightOgImage, ogSize } from "@/lib/seo/og-image";

export const size = ogSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSpotlightOgImage({
    eyebrow: "For companies",
    title: "Find the right face, voice or creator.",
    highlight: "By Friday.",
  });
}
