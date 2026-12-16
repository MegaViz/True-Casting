/**
 * Home route metadata and composition (MARKETING_BLUEPRINT §2 & §4.2).
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FullLandingPage } from "@/components/landing/full-landing-page";
import { SiteSchema } from "@/components/seo/site-schema";
import { features } from "@/config/features";
import type { PricingCatalog } from "@/lib/api/types";
import { publicGet } from "@/lib/server/public-api";
import { generateMetadata } from "@/lib/shared/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Casting Calls & Brand Collabs in Hyderabad",
  description:
    "Find casting calls and brand collaborations from verified companies in Hyderabad. Free for talent. Companies post free and pay only to chat.",
  canonical: "/",
});

export const revalidate = 300;

export default async function Home() {
  if (!features.marketingSite) redirect("/auth/sign-in");
  const pricing = await publicGet<PricingCatalog>("/public/pricing", {
    revalidate: 300,
  });
  return (
    <>
      <SiteSchema />
      <FullLandingPage pricing={pricing} />
    </>
  );
}
