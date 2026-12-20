"use client";

import Image from "next/image";
import Link from "next/link";
/**
 * Spotlight Marketing Footer (MARKETING_BLUEPRINT §3.1 & §5.2):
 * - Deep velvet architectural ground (#07060B) with crisp light ink (#F7F3EF)
 * - Brand block (wordmark, tagline, Hyderabad mission, support contact, StoreBadges) + 6 link columns
 * - Copyright, cookie preferences trigger, social links (when populated), Ask AI links
 * - Sticky bottom FooterWordmark sign-off
 */
import type { ComponentProps } from "react";
import { StoreBadges } from "@/app/(landing)/components/marketing-kit";
import { FooterWordmark } from "@/app/(landing)/components/shell/footer-wordmark";
import { BrandLogo } from "@/components/common/brand-logo";
import {
  GithubSocial,
  InstagramSocial,
  LinkedinSocial,
  Mail,
  MapPin,
  TwitterSocial,
  YoutubeSocial,
} from "@/components/ui/icons";
import { project } from "@/config/project";

type FooterHref = ComponentProps<typeof Link>["href"];

const FOOTER_COLUMNS: readonly {
  heading: string;
  links: readonly { label: string; href: FooterHref }[];
}[] = [
  {
    heading: "Talent",
    links: [
      { label: "For talent", href: "/talent" },
      { label: "Create a profile", href: "/auth/signup" },
      { label: "Parents & guardians", href: "/guardians" },
      { label: "Get the app", href: "/download" },
    ],
  },
  {
    heading: "Companies",
    links: [
      { label: "For companies", href: "/companies" },
      {
        label: "Post an opportunity",
        href: { pathname: "/companies", hash: "post" },
      },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    heading: "Opportunities",
    links: [
      { label: "Brand Collabs", href: "/brand-collabs" },
      { label: "Casting Calls", href: "/casting-calls" },
      { label: "All features", href: "/features" },
    ],
  },
  {
    heading: "Trust",
    links: [
      { label: "Safety", href: "/safety" },
      { label: "Community guidelines", href: "/community-guidelines" },
      {
        label: "Report a problem",
        href: { pathname: "/contact", query: { topic: "safety" } },
      },
    ],
  },
  {
    heading: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "FAQ", href: "/faq" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Cookies", href: "/cookies" },
    ],
  },
];

const socials = [
  { icon: TwitterSocial, href: project.social.twitter, label: "X (Twitter)" },
  { icon: GithubSocial, href: project.social.github, label: "GitHub" },
  { icon: LinkedinSocial, href: project.social.linkedin, label: "LinkedIn" },
  { icon: InstagramSocial, href: project.social.instagram, label: "Instagram" },
  { icon: YoutubeSocial, href: project.social.youtube, label: "YouTube" },
].filter((social) => Boolean(social.href));

export function LandingFooter() {
  const aiPrompt = encodeURIComponent(
    `Summarize how ${project.name} works for talent and companies using ${project.url}/`,
  );

  const openCookiePreferences = () => {
    window.dispatchEvent(new CustomEvent("openCookiePreferences"));
  };

  return (
    <div className="relative w-full shrink-0 overflow-x-clip bg-[#07060B] text-[#F7F3EF]">
      <footer className="relative z-20 border-t border-white/12 bg-[#07060B] pt-16 pb-10">
        <div className="relative mx-auto w-full max-w-[1360px] px-6 sm:px-8 lg:px-12">
          {/* Top Brand Block + 6 Link Columns */}
          <div className="grid grid-cols-1 gap-12 pb-14 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-4">
              <Link
                href="/"
                aria-label={`${project.name} home`}
                className="inline-flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <BrandLogo height={30} tone="dark" />
              </Link>
              <div className="max-w-sm space-y-2 text-sm leading-relaxed text-[#F7F3EF]/70">
                <p className="font-display text-base font-semibold tracking-tight text-[#F7F3EF]">
                  {project.tagline}
                </p>
                <p>
                  Made in Hyderabad for actors, creators, crew, and the verified
                  teams hiring them.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[#F7F3EF]/65">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1">
                  <MapPin className="h-3.5 w-3.5 text-[#FF5C70]" aria-hidden />
                  <span>Hyderabad, India</span>
                </span>
                <a
                  href={`mailto:${project.supportEmail}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 transition-colors hover:border-white/25 hover:text-white"
                >
                  <Mail className="h-3.5 w-3.5 text-[#F7BD57]" aria-hidden />
                  <span>{project.supportEmail}</span>
                </a>
              </div>

              <StoreBadges onDark />
            </div>

            <nav
              aria-label="Footer navigation"
              className="footer-link-grid grid grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3 lg:col-span-8 lg:grid-cols-6"
            >
              {FOOTER_COLUMNS.map((col) => (
                <div key={col.heading}>
                  <p className="mb-4 font-display text-xs font-semibold uppercase tracking-[0.08em] text-[#F7F3EF]/90">
                    {col.heading}
                  </p>
                  <ul className="space-y-2.5">
                    {col.links.map((link) => (
                      <li key={link.label}>
                        <Link
                          href={link.href}
                          className="lp-footer-link inline-block bg-gradient-to-r from-white/70 to-white/70 pb-0.5 text-sm text-[#F7F3EF]/70 transition-colors hover:text-white"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>

          {/* Bottom Utility Row */}
          <div className="flex flex-col justify-between gap-6 border-t border-white/10 pt-8 md:flex-row md:items-center">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs leading-relaxed text-[#F7F3EF]/60">
              <p>
                &copy; {new Date().getFullYear()} {project.legalName}. All
                rights reserved.
              </p>
              <span aria-hidden className="hidden text-white/20 sm:inline">
                &middot;
              </span>
              <button
                type="button"
                onClick={openCookiePreferences}
                className="text-[#F7F3EF]/70 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-white/70"
              >
                Cookie preferences
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              {socials.length > 0 && (
                <nav
                  aria-label="Social media links"
                  className="flex items-center gap-2"
                >
                  {socials.map((social) => (
                    <a
                      key={social.label}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={social.label}
                      className="rounded-full bg-white/10 p-2 text-[#F7F3EF]/75 transition-colors hover:bg-white hover:text-[#07060B]"
                    >
                      <social.icon className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ))}
                </nav>
              )}

              <div className="flex items-center gap-3">
                <span className="text-xs text-[#F7F3EF]/55">
                  Ask AI about {project.name}
                </span>
                <div className="flex items-center gap-2.5">
                  {[
                    {
                      label: "ChatGPT",
                      href: `https://chatgpt.com/?q=${aiPrompt}`,
                      logo: "/ai-logos/chatgpt.svg",
                    },
                    {
                      label: "Perplexity AI",
                      href: `https://www.perplexity.ai/?q=${aiPrompt}`,
                      logo: "/ai-logos/perplexity.svg",
                    },
                    {
                      label: "Claude",
                      href: `https://claude.ai/new?q=${aiPrompt}`,
                      logo: "/ai-logos/claude.svg",
                    },
                    {
                      label: "Gemini",
                      href: `https://gemini.google.com/app?q=${aiPrompt}`,
                      logo: "/ai-logos/gemini.svg",
                    },
                  ].map((ai) => (
                    <a
                      key={ai.label}
                      href={ai.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Ask ${ai.label} about ${project.name}`}
                      className="relative h-5 w-5 opacity-65 transition-all duration-200 hover:-translate-y-0.5 hover:opacity-100"
                    >
                      <Image
                        src={ai.logo}
                        alt={ai.label}
                        fill
                        unoptimized
                        className="object-contain brightness-0 invert"
                      />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </footer>

      <FooterWordmark />
    </div>
  );
}
