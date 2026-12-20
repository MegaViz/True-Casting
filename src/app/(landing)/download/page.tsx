/**
 * Get the App page (/download, MARKETING_BLUEPRINT §0.1, §0.6, §3.3):
 * While store links are empty: H1 "The casting and brand collab app is coming soon."
 * CTA "Create your free profile" -> /auth/signup.
 * Once live: store badges, QR smart link, MobileApplication schema.
 */
import type { Metadata } from "next";
import {
  FeatureCard,
  PageHero,
  Section,
  StoreBadges,
} from "@/app/(landing)/components/marketing-kit";
import { ProductScreen } from "@/app/(landing)/components/product-mockups";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { Bell, Globe, Smartphone, Video } from "@/components/ui/icons";
import { project } from "@/config/project";
import { generateMetadata } from "@/lib/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Get the App for Casting Calls & Brand Collabs",
  description: `Get started on the web with a free ${project.name} profile for casting calls and brand collaborations, and check availability of the Android and iOS apps.`,
  canonical: "/download",
});

const reasons = [
  {
    icon: Bell,
    title: "Status updates when things move",
    body: "Follow every application from Applied to Shortlisted and Selected.",
  },
  {
    icon: Video,
    title: "Self-tape auditions",
    body: "Upload your audition video directly to a casting call and track when it is viewed.",
  },
  {
    icon: Globe,
    title: "In English today",
    body: "Use True Casting in English on the web today. Telugu and Hindi support are coming soon.",
  },
] as const;

export default function DownloadPage() {
  const hasStores = Boolean(project.apps.appStore || project.apps.playStore);

  return (
    <>
      {/* 1. Hero with dual phones over spotlight */}
      <PageHero
        eyebrow="Get the app"
        title={
          hasStores
            ? "The casting and brand collab app in your pocket."
            : "The casting and brand collab app is coming soon."
        }
        lead={
          hasStores
            ? "Build your profile, apply, send audition videos and chat with companies, all from your phone."
            : "The Android and iOS apps are on the way. Create a free profile for casting calls and brand collaborations on the web today."
        }
        primaryCta={{
          label: "Create your free profile",
          href: "/auth/signup",
        }}
        secondaryCta={{
          label: "Sign in",
          href: "/auth/sign-in",
        }}
        media={
          <div className="relative grid grid-cols-1 gap-6 sm:grid-cols-2 lg:gap-4">
            <div className="sm:translate-y-4">
              <ProductScreen id="UI-DL-01" />
            </div>
            <div className="hidden sm:block sm:-translate-y-4">
              <ProductScreen id="UI-DL-02" />
            </div>
          </div>
        }
      >
        <div className="space-y-6">
          <StoreBadges size="lg" />

          <div className="hidden max-w-md items-center gap-4 rounded-[20px] border border-border bg-card p-4 md:flex">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-raised text-foreground">
              <Smartphone className="h-7 w-7 text-accent" />
            </div>
            <div className="text-sm">
              <p className="font-semibold text-foreground">
                iOS &amp; Android apps
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {hasStores
                  ? `Visit ${project.domain}/download on your phone to install.`
                  : "Store links go live at mobile launch. Create your profile on the web today."}
              </p>
            </div>
          </div>

          <Breadcrumbs items={[{ name: "Get the App", url: "/download" }]} />
        </div>
      </PageHero>

      {/* 2. Three reasons */}
      <Section className="border-t border-border/60 bg-surface-raised/35">
        <h2 className="sr-only">What the app helps you do</h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {reasons.map((item) => (
            <FeatureCard
              key={item.title}
              icon={<item.icon className="h-5 w-5" />}
              title={item.title}
              body={item.body}
            />
          ))}
        </div>

        <p className="mt-10 text-center text-[13px] font-medium text-muted-foreground">
          Android 8.0 or later. iOS 15 or later.
        </p>
      </Section>
    </>
  );
}
