/**
 * Public share page of a LIVE listing (GET /public/listings/:slug): a
 * server-rendered preview with the company badge and no budget details, plus
 * "Apply on True Casting", JobPosting JSON-LD (paid casting calls only),
 * and a "What is True Casting?" footer block.
 */
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ListingShareLinks } from "@/app/(landing)/components/listing-share-links";
import { Breadcrumbs } from "@/app/(landing)/components/seo/breadcrumbs";
import { JsonLd } from "@/app/(landing)/components/seo/json-ld";
import { project } from "@/config/project";
import type { Catalog, PublicListing } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { profilePath, profileUrl } from "@/lib/profile-urls";
import { generateMetadata as buildMetadata } from "@/lib/seo/metadata-generator";
import { publicGet, publicGetOrNotFound } from "@/lib/server/public-api";
import { publicListingSchema } from "@/lib/server/public-schemas";

export const revalidate = 120;

type Props = { params: Promise<{ slug: string }> };

const SLUG = /^[a-z0-9-]{3,160}$/;

const load = cache(async (slug: string) => {
  if (!SLUG.test(slug)) return null;
  const result = await publicGetOrNotFound(
    `/public/listings/${encodeURIComponent(slug)}`,
    120,
    publicListingSchema,
  );
  if (!result) throw new Error("Public listing data unavailable");
  return "notFound" in result ? null : result.data;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const listing = await load(slug);
  if (!listing) notFound();
  const kind =
    listing.type === "COLLAB" ? "Brand collaboration" : "Casting call";
  const title = listing.title.replace(/\s+/g, " ").trim();
  const description =
    `${kind} by ${listing.company.name}. ${listing.description}`
      .replace(/\s+/g, " ")
      .trim();
  const clip = (value: string, max: number) =>
    value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;

  return buildMetadata({
    title: clip(
      title.length < 35 ? `${title} · ${kind}` : title,
      60 - project.name.length - 3,
    ),
    description: clip(description, 160),
    canonical: `/l/${listing.slug}`,
  });
}

function buildJobPostingSchema(
  listing: PublicListing,
  where: string,
): Record<string, unknown> | null {
  const deadline = listing.applyBy
    ? `${listing.applyBy.slice(0, 10)}T23:59:59+05:30`
    : null;
  if (
    listing.type !== "CASTING" ||
    listing.compensationType !== "PAID" ||
    !listing.publishedAt ||
    !deadline ||
    Date.parse(deadline) < Date.now() ||
    listing.isRemote ||
    listing.cityIds.length !== 1 ||
    !where ||
    !listing.description.trim() ||
    listing.description.length >= 500
  ) {
    return null;
  }
  const descriptionHtml = listing.description
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/\r?\n/g, "<br>");

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: listing.title,
    description: `<p>${descriptionHtml}</p>`,
    datePosted: listing.publishedAt,
    validThrough: deadline,
    hiringOrganization: {
      "@type": "Organization",
      name: listing.company.name,
      sameAs: profileUrl("company", listing.company.handle),
    },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: where,
        addressCountry: "IN",
      },
    },
  };
}

function ListingRolesList({ roles }: { roles: PublicListing["roles"] }) {
  if (roles.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-foreground">Roles</h2>
      <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card">
        {roles.map((role) => (
          <li
            key={`${role.title}-${role.ageMin ?? "x"}-${role.ageMax ?? "x"}`}
            className="px-5 py-3 text-sm"
          >
            <span className="font-medium text-foreground">{role.title}</span>
            {(role.ageMin || role.ageMax) && (
              <span className="text-muted-foreground">
                {" "}
                · age {role.ageMin ?? "?"}–{role.ageMax ?? "?"}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function PublicListingPage({ params }: Props) {
  const { slug } = await params;
  const listing = await load(slug);
  if (!listing) notFound();
  const catalog = await publicGet<Catalog>("/public/catalog", {
    revalidate: 3600,
  });
  const city = (id: number) =>
    catalog?.cities.find((c) => c.id === id)?.label ?? null;
  const category = (code: string) =>
    catalog?.categories.find((c) => c.code === code)?.label ?? code;
  const language = (code: string) =>
    catalog?.languages.find((l) => l.code === code)?.label ?? code;
  const where = listing.isRemote
    ? "Remote"
    : listing.cityIds.map(city).filter(Boolean).join(", ");
  const languages = listing.languageCodes
    .map(language)
    .filter(Boolean)
    .join(", ");
  const stores = [
    { label: "Get it on Google Play", href: project.apps.playStore },
    { label: "Download on the App Store", href: project.apps.appStore },
  ].filter((store) => store.href.length > 0);
  const jobPostingSchema = buildJobPostingSchema(listing, where);

  return (
    <div className="mx-auto max-w-3xl px-4 py-20 sm:py-28">
      {jobPostingSchema ? <JsonLd data={jobPostingSchema} /> : null}

      <Breadcrumbs
        items={[{ name: listing.title, url: `/l/${listing.slug}` as Route }]}
        className="mb-6"
      />

      <p className="text-sm font-semibold text-accent-text">
        {listing.type === "COLLAB" ? "Brand Collab" : "Casting Call"}
      </p>
      <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-foreground">
        {listing.title}
      </h1>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Link
          href={profilePath("company", listing.company.handle) as Route}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {listing.company.name}
        </Link>
        {listing.company.verified && (
          <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            Verified company
          </span>
        )}
      </p>
      <dl className="mt-8 grid gap-4 text-sm sm:grid-cols-2 md:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Where</dt>
          <dd className="mt-0.5 text-foreground">{where || "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Languages</dt>
          <dd className="mt-0.5 text-foreground">{languages || "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Apply by</dt>
          <dd className="mt-0.5 text-foreground">
            {formatDate(listing.applyBy)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Categories</dt>
          <dd className="mt-0.5 text-foreground">
            {listing.categoryCodes.map(category).join(", ") || "—"}
          </dd>
        </div>
      </dl>
      <p className="mt-8 whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">
        {listing.description}
        {listing.description.length >= 500 ? "…" : ""}
      </p>
      <ListingRolesList roles={listing.roles} />
      <section className="mt-10 rounded-2xl border border-border bg-card p-6">
        <h2 className="text-lg font-semibold text-foreground">
          Apply on {project.name}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Applying is free for talent. Sign up or{" "}
          <Link
            href={{
              pathname: "/auth/sign-in",
              query: { next: `/home/listing/${listing.id}` },
            }}
            className="font-medium text-accent-text underline underline-offset-4"
          >
            sign in to view this listing
          </Link>{" "}
          for full details, disclosures and the application.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/auth/signup"
            className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
          >
            Apply on {project.name}
          </Link>
          {stores.map((store) => (
            <a
              key={store.href}
              href={store.href}
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center rounded-full border border-border-strong px-6 text-sm font-semibold text-foreground"
            >
              {store.label}
            </a>
          ))}
        </div>
      </section>

      <section className="mt-8 rounded-2xl border border-border/80 bg-surface-raised/50 p-6">
        <h2 className="font-display text-lg font-semibold text-foreground">
          What is {project.name}?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {project.description}
        </p>
      </section>
      <ListingShareLinks type={listing.type} after={listing.slug} />
    </div>
  );
}
