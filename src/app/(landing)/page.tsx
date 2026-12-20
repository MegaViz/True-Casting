/**
 * Home route metadata and composition (MARKETING_BLUEPRINT §2 & §4.2).
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FullLandingPage } from "@/app/(landing)/components/home/full-landing-page";
import { SiteSchema } from "@/app/(landing)/components/home/site-schema";
import { features } from "@/config/features";
import type { PricingCatalog } from "@/lib/api/types";
import { generateMetadata } from "@/lib/seo/metadata-generator";
import { publicGet } from "@/lib/server/public-api";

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
