/**
 * Contact page (/contact, §11.5):
 * Left column: 3 contact route cards + IMG-CON-01; Right column: ContactForm.
 */
import type { Metadata } from "next";
import { type CSSProperties, Suspense } from "react";
import { LandingMedia } from "@/app/(landing)/components/landing-media";
import {
  DisplayHeading,
  Eyebrow,
} from "@/app/(landing)/components/marketing-kit";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { ContactForm } from "@/app/(landing)/contact/components/contact-form";
import {
  ArrowRight,
  HelpCircle,
  Mail,
  ShieldAlert,
} from "@/components/ui/icons";
import { project } from "@/config/project";

import { generateMetadata } from "@/lib/seo/metadata-generator";

export const metadata: Metadata = generateMetadata({
  title: "Contact and Support for Talent & Companies",
  description: `Contact ${project.name} for help with your profile, verification, listings or credits. Reach the team for hiring and partnerships or to report a safety concern.`,
  canonical: "/contact",
});

const routes = [
  {
    icon: HelpCircle,
    title: "Help with the app",
    body: "Account, profile, applications or credits.",
    actionLabel: "Email support",
    href: `mailto:${project.supportEmail}?subject=Help`,
  },
  {
    icon: Mail,
    title: "Hiring and partnerships",
    body: "Agencies, production houses and brands planning larger campaigns.",
    actionLabel: "Email us",
    href: `mailto:${project.supportEmail}?subject=Partnership`,
  },
  {
    icon: ShieldAlert,
    title: "Report a safety concern",
    body: "Something wrong in a chat, profile or listing.",
    actionLabel: "Report now",
    href: `mailto:${project.supportEmail}?subject=Safety`,
    note: "In the app, use Report for the fastest response.",
  },
] as const;

export default function ContactPage() {
  return (
    <section className="tc-stage pb-24 pt-28 md:pb-32 md:pt-36">
      <div className="mx-auto w-full max-w-[1200px] px-6 sm:px-8 lg:px-12">
        <Breadcrumbs
          items={[{ name: "Contact", url: "/contact" }]}
          className="mb-8"
        />

        <div className="mb-14 max-w-2xl space-y-4">
          <Eyebrow>Contact</Eyebrow>
          <DisplayHeading size="lg">Contact {project.name}</DisplayHeading>
          <p
            data-enter
            style={{ "--d": "450ms" } as CSSProperties}
            className="text-lg leading-[1.55] text-muted-foreground md:text-xl"
          >
            Pick the route that fits and we&apos;ll get it to the right person.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
          {/* Left column: 3 contact route cards + optional IMG-CON-01 */}
          <div data-reveal="stagger" className="space-y-5 lg:col-span-5">
            {routes.map((route) => (
              <div
                key={route.title}
                className="tc-vf tc-vf-hover rounded-[12px] border border-border bg-card p-7"
              >
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-raised text-accent">
                  <route.icon className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-semibold text-foreground">
                  {route.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {route.body}
                </p>
                {"note" in route && route.note ? (
                  <p className="mt-2 text-xs font-medium text-foreground/80">
                    {route.note}
                  </p>
                ) : null}
                <a
                  href={route.href}
                  className="group mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-text hover:text-accent"
                >
                  <span>{route.actionLabel}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </a>
              </div>
            ))}

            <div className="max-w-[180px] pt-2">
              <LandingMedia id="IMG-CON-01" sizes="180px" />
            </div>
          </div>

          {/* Right column: Contact form */}
          <div className="lg:col-span-7">
            <Suspense
              fallback={
                <div className="h-[520px] rounded-[24px] border border-border bg-card p-8" />
              }
            >
              <ContactForm />
            </Suspense>
          </div>
        </div>
      </div>
    </section>
  );
}
