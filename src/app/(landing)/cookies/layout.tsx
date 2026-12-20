/** Metadata-only layout for /cookies; renders children unchanged. */
import type { Metadata } from "next";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/shared/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Cookie Policy and Website Cookie Choices",
  description: `Read the ${project.name} Cookie Policy to learn which website cookies are essential, how analytics and functional cookies are used, and how to manage them.`,
  canonical: "/cookies",
});

export default function CookiesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
