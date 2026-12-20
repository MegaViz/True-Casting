import { createSpotlightOgImage, ogSize } from "@/app/(landing)/utils/og-image";
import { publicGetOrNotFound } from "@/lib/server/public-api";
import { publicListingSchema } from "@/lib/server/public-schemas";

export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 600;

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = /^[a-z0-9-]{3,160}$/.test(slug)
    ? await publicGetOrNotFound(
        `/public/listings/${encodeURIComponent(slug)}`,
        600,
        publicListingSchema,
      )
    : null;
  const listing = result && "data" in result ? result.data : null;
  return createSpotlightOgImage({
    eyebrow: listing
      ? `${listing.type === "COLLAB" ? "Brand Collab" : "Casting Call"} · ${listing.company.name}`
      : "Opportunity",
    title: listing?.title.slice(0, 90) ?? "Open in the app",
  });
}
