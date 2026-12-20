import { createSpotlightOgImage, ogSize } from "@/app/(landing)/utils/og-image";
import { project } from "@/config/project";

export const size = ogSize;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return createSpotlightOgImage({
    eyebrow: "Trust & safety",
    title: "Safe isn't a promise.",
    highlight: `It's the way ${project.name} is built.`,
  });
}
