/**
 * Public company profile at `/c/handle`: identity, verification badge and
 * the company's live listings (each linking to its `/l/<slug>` share page).
 * Billing, GSTIN and work email never reach this page. ProfilePage +
 * Organization JSON-LD.
 */
import type { Metadata, Route } from "next";
import Link from "next/link";
import { JsonLd } from "@/app/(landing)/components/seo/json-ld";
import { project } from "@/config/project";
import type { Catalog, PublicCompany } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { profilePath, profileUrl } from "@/lib/profile-urls";
import { safeHref } from "@/lib/safe-href";
import { generateMetadata as buildMetadata } from "@/lib/seo/metadata-generator";
import { publicGet } from "@/lib/server/public-api";
import { loadPublicProfile } from "@/lib/server/public-profile";

export const revalidate = 120;

type Props = { params: Promise<{ handle: string }> };

async function load(segment: string): Promise<PublicCompany> {
  const profile = await loadPublicProfile("company", segment);
  return (profile as Extract<typeof profile, { type: "company" }>).company;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const company = await load((await params).handle);
  const description = (
    company.about?.replace(/\s+/g, " ").trim() ||
    `${company.name} posts brand collabs and casting calls on ${project.name}.`
  ).slice(0, 160);
  return buildMetadata({
    title: company.name,
    description,
    canonical: profilePath("company", company.handle),
  });
}

export default async function PublicCompanyPage({ params }: Props) {
  const company = await load((await params).handle);
  const catalog = await publicGet<Catalog>("/public/catalog", {
    revalidate: 3600,
  });
  const city = company.cityId
    ? catalog?.cities.find((c) => c.id === company.cityId)?.label
    : null;
  const category = company.categoryCode
    ? (catalog?.categories.find((c) => c.code === company.categoryCode)
        ?.label ?? null)
    : null;
  const website = company.website ? safeHref(company.website) : null;
  const url = profileUrl("company", company.handle);

  return (
    <div className="mx-auto max-w-3xl px-4 py-20 sm:py-28">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          url,
          mainEntity: {
            "@type": "Organization",
            name: company.name,
            url,
            ...(company.logoUrl ? { logo: company.logoUrl } : {}),
            ...(company.about ? { description: company.about } : {}),
            ...(website ? { sameAs: [website] } : {}),
          },
        }}
      />

      <header className="flex items-center gap-5">
        {company.logoUrl ? (
          <img
            src={company.logoUrl}
            alt={`${company.name} logo`}
            width={80}
            height={80}
            className="h-20 w-20 shrink-0 rounded-2xl border border-border object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-muted font-display text-3xl font-bold text-muted-foreground"
          >
            {company.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            {company.name}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>/c/{company.handle}</span>
            {company.verified && (
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                Verified company
              </span>
            )}
          </p>
        </div>
      </header>

      <dl className="mt-8 grid gap-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Type</dt>
          <dd className="mt-0.5 text-foreground">{category || "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Based in</dt>
          <dd className="mt-0.5 text-foreground">{city || "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Website</dt>
          <dd className="mt-0.5 truncate text-foreground">
            {website ? (
              <a
                href={website}
                rel="noopener noreferrer nofollow"
                target="_blank"
                className="font-medium text-accent-text underline underline-offset-4"
              >
                {company.website}
              </a>
            ) : (
              (company.website ?? "—")
            )}
          </dd>
        </div>
      </dl>

      {company.about && (
        <p className="mt-8 whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">
          {company.about}
        </p>
      )}

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-foreground">
          Open opportunities
        </h2>
        {company.listings.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            No open listings right now.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-card">
            {company.listings.map((listing) => (
              <li key={listing.slug}>
                <Link
                  href={`/l/${listing.slug}` as Route}
                  className="flex items-center justify-between gap-4 px-5 py-3 text-sm hover:bg-muted/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-foreground">
                      {listing.title}
                    </span>
                    <span className="text-muted-foreground">
                      {listing.type === "COLLAB"
                        ? "Brand Collab"
                        : "Casting Call"}
                    </span>
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {formatDate(listing.publishedAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10 rounded-2xl border border-border bg-card p-6">
        <h2 className="text-lg font-semibold text-foreground">
          Find work on {project.name}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Applying is free for talent. Sign up to apply to {company.name}'s
          listings.
        </p>
        <Link
          href="/auth/signup"
          className="mt-4 inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
        >
          Join {project.name}
        </Link>
      </section>
    </div>
  );
}
