import { project } from "@/config/project";
import { createSpotlightOgImage, ogSize } from "@/lib/seo/og-image";

export const size = ogSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSpotlightOgImage({
    eyebrow: "Trust & safety",
    title: "Safe isn't a promise.",
    highlight: `It's the way ${project.name} is built.`,
  });
}
