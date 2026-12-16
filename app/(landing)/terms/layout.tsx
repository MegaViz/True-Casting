/** Metadata-only layout for /terms; renders children unchanged. */
import type { Metadata } from "next";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/shared/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Terms of Service for Talent and Companies",
  description: `Read the ${project.name} Terms of Service for talent and companies, including rules for accounts, casting calls and brand collabs, credits, and acceptable use.`,
  canonical: "/terms",
});

export default function TermsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
