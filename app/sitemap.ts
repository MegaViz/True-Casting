/** Canonical URLs for public marketing pages, published listing shares and public profiles. */
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { features } from "@/config/features";
import { profilePath } from "@/lib/profile-urls";
import {
  getPublicListingIndex,
  getPublicProfileIndex,
} from "@/lib/server/public-api";
import { getRequiredSiteUrl } from "@/lib/site-config";

const marketingPaths = [
  "/",
  "/about",
  "/brand-collabs",
  "/casting-calls",
  "/community-guidelines",
  "/companies",
  "/contact",
  "/cookies",
  "/download",
  "/faq",
  "/features",
  "/guardians",
  "/pricing",
  "/privacy",
  "/safety",
  "/talent",
  "/terms",
];

// Date of the content and metadata revision shared by these pages.
const marketingLastModified = "2026-11-29";

/** Public `/@handle` and `/c/handle` pages, read from the paginated profile index. */
async function addProfiles(
  pages: MetadataRoute.Sitemap,
  baseUrl: string,
  type: "talent" | "company",
) {
  let after: string | undefined;
  do {
    const page = await getPublicProfileIndex({ type, after });
    if (!page) throw new Error("Public profile sitemap data unavailable");
    for (const profile of page.items) {
      pages.push({
        url: `${baseUrl}${profilePath(type, profile.handle)}`,
        lastModified: profile.updatedAt,
      });
    }
    if (pages.length > 50_000) throw new Error("Sitemap exceeds 50,000 URLs");
    after = page.nextCursor ?? undefined;
  } while (after);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const baseUrl = getRequiredSiteUrl();
  const pages: MetadataRoute.Sitemap = marketingPaths
    .filter((path) => path !== "/" || features.marketingSite)
    .map((path) => ({
      url: `${baseUrl}${path}`,
      lastModified: marketingLastModified,
    }));

  // shortcut: a single sitemap supports 50,000 URLs, split it before reaching that limit.
  let after: string | undefined;
  do {
    const page = await getPublicListingIndex({ after });
    if (!page) throw new Error("Public listing sitemap data unavailable");
    for (const listing of page.items) {
      pages.push({
        url: `${baseUrl}/l/${listing.slug}`,
        lastModified: listing.updatedAt,
      });
    }
    if (pages.length > 50_000) throw new Error("Sitemap exceeds 50,000 URLs");
    after = page.nextCursor ?? undefined;
  } while (after);

  for (const type of ["talent", "company"] as const)
    await addProfiles(pages, baseUrl, type);

  return pages;
}
