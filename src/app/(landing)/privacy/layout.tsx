/** Metadata-only layout for /privacy; renders children unchanged. */
import type { Metadata } from "next";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/shared/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Privacy Policy and Personal Data Rights",
  description: `Read the ${project.name} Privacy Policy to learn what personal data the service collects, how it is used and shared, and what rights you have over your data.`,
  canonical: "/privacy",
});

export default function PrivacyLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
