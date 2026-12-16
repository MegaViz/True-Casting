import type { Metadata } from "next";
import { project } from "@/config/project";

export const defaultSocialImage = {
  url: project.logos.socialPreview,
  width: 1200,
  height: 630,
  alt: project.name,
  type: "image/png",
};

/** Page-specific fields. Next fills social images from opengraph-image files. */
export function generateMetadata({
  title,
  description,
  canonical,
}: {
  title: string;
  description: string;
  canonical: string;
}): Metadata {
  const brandedTitle = `${title} | ${project.name}`;

  return {
    title: canonical === "/" ? { absolute: brandedTitle } : title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: canonical,
      siteName: project.name,
      title: brandedTitle,
      description,
      ...(canonical === "/" ? { images: [defaultSocialImage] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      ...(project.social.twitterHandle
        ? { site: `@${project.social.twitterHandle}` }
        : {}),
    },
  };
}
