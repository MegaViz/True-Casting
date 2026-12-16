import { createSpotlightOgImage, ogSize } from "@/lib/seo/og-image";

export const size = ogSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSpotlightOgImage({
    eyebrow: "Parents & guardians",
    title: "Your child's talent.",
    highlight: "Your account. Your call.",
  });
}
