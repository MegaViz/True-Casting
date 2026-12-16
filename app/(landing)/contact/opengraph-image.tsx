import { createSpotlightOgImage, ogSize } from "@/lib/seo/og-image";

export const size = ogSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSpotlightOgImage({
    eyebrow: "Contact",
    title: "Talk to us.",
    highlight: "We'll route it to the right team.",
  });
}
