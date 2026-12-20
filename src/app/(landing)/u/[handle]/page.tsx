/**
 * Public talent profile, served at `/@handle` (rewritten here by
 * next.config.ts). Adults with a visible profile only; the API leaves out
 * social handles, links, rates, DOB and guardian details, which stay behind
 * sign-in and the paid unlock. ProfilePage + Person JSON-LD.
 */
import type { Metadata, Route } from "next";
import Link from "next/link";
import { JsonLd } from "@/app/(landing)/components/seo/json-ld";
import { project } from "@/config/project";
import type { Catalog, MediaView, PublicTalent } from "@/lib/api/types";
import { profilePath, profileUrl } from "@/lib/profile-urls";
import { generateMetadata as buildMetadata } from "@/lib/seo/metadata-generator";
import { publicGet } from "@/lib/server/public-api";
import { FOLLOWER_TIERS, loadPublicProfile } from "@/lib/server/public-profile";

export const revalidate = 120;

type Props = { params: Promise<{ handle: string }> };

async function load(segment: string): Promise<PublicTalent> {
  const profile = await loadPublicProfile("talent", segment);
  return (profile as Extract<typeof profile, { type: "talent" }>).talent;
}

const nameOf = (talent: PublicTalent) =>
  talent.stageName?.trim() || talent.displayName;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const talent = await load((await params).handle);
  const name = nameOf(talent);
  const description = (
    talent.bio?.replace(/\s+/g, " ").trim() ||
    `${name} is on ${project.name}. See their portfolio and invite them to brand collabs and casting calls.`
  ).slice(0, 160);
  return buildMetadata({
    title: `${name} (@${talent.handle})`,
    description,
    canonical: profilePath("talent", talent.handle),
  });
}

const imageOf = (media: MediaView | null) =>
  media?.variants.w720 ?? media?.variants.w320 ?? media?.url ?? null;

function personSchema(
  talent: PublicTalent,
  facts: {
    name: string;
    url: string;
    photo: string | null;
    city: string | null | undefined;
    categories: string[];
  },
): Record<string, unknown> {
  const { name, url, photo, city, categories } = facts;
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    mainEntity: {
      "@type": "Person",
      name,
      alternateName: `@${talent.handle}`,
      url,
      ...(photo ? { image: photo } : {}),
      ...(talent.bio ? { description: talent.bio } : {}),
      ...(city
        ? {
            homeLocation: {
              "@type": "Place",
              address: {
                "@type": "PostalAddress",
                addressLocality: city,
                addressCountry: "IN",
              },
            },
          }
        : {}),
      ...(categories.length ? { jobTitle: categories.join(", ") } : {}),
    },
  };
}

/** Showreel and photos; signed media URLs come straight from the API. */
function TalentMedia({ talent, name }: { talent: PublicTalent; name: string }) {
  const photos = [...talent.media.castingPhotos, ...talent.media.portfolio]
    .map((slot) => slot.media)
    .filter((media): media is MediaView => Boolean(imageOf(media)));
  const showreel = talent.media.showreel[0]?.media ?? null;
  return (
    <>
      {showreel?.url && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-foreground">Showreel</h2>
          <video
            controls
            preload="metadata"
            poster={showreel.posterUrl ?? undefined}
            src={showreel.url}
            className="mt-3 w-full rounded-2xl bg-black"
          />
        </section>
      )}

      {photos.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-foreground">Photos</h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {photos.map((media, index) => (
              <li key={media.id}>
                <img
                  src={imageOf(media) ?? ""}
                  alt={`${name}, photo ${index + 1}`}
                  loading="lazy"
                  width={media.width ?? 640}
                  height={media.height ?? 800}
                  className="aspect-[4/5] w-full rounded-xl object-cover"
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default async function PublicTalentPage({ params }: Props) {
  const talent = await load((await params).handle);
  const catalog = await publicGet<Catalog>("/public/catalog", {
    revalidate: 3600,
  });
  const label =
    (list: { code: string; label: string }[] | undefined) => (code: string) =>
      list?.find((item) => item.code === code)?.label ?? code;
  const city = talent.cityId
    ? catalog?.cities.find((c) => c.id === talent.cityId)?.label
    : null;
  const categories = talent.categoryCodes.map(label(catalog?.categories));
  const languages = talent.languageCodes.map(label(catalog?.languages));
  const niches = talent.nicheCodes.map(label(catalog?.niches));
  const name = nameOf(talent);
  const photo = imageOf(talent.profilePhoto);
  const url = profileUrl("talent", talent.handle);

  return (
    <div className="mx-auto max-w-3xl px-4 py-20 sm:py-28">
      <JsonLd
        data={personSchema(talent, { name, url, photo, city, categories })}
      />

      <header className="flex items-center gap-5">
        {photo ? (
          <img
            src={photo}
            alt={name}
            width={96}
            height={96}
            className="h-24 w-24 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-muted font-display text-3xl font-bold text-muted-foreground"
          >
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            {name}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>@{talent.handle}</span>
            {talent.kycVerified && (
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                ID verified
              </span>
            )}
          </p>
        </div>
      </header>

      <dl className="mt-8 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Based in</dt>
          <dd className="mt-0.5 text-foreground">{city || "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Languages</dt>
          <dd className="mt-0.5 text-foreground">
            {languages.join(", ") || "—"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Works as</dt>
          <dd className="mt-0.5 text-foreground">
            {categories.join(", ") || "—"}
          </dd>
        </div>
        {talent.followerTier && (
          <div>
            <dt className="text-muted-foreground">Audience</dt>
            <dd className="mt-0.5 text-foreground">
              {FOLLOWER_TIERS[talent.followerTier] ?? talent.followerTier}
            </dd>
          </div>
        )}
        {niches.length > 0 && (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">Content niches</dt>
            <dd className="mt-0.5 text-foreground">{niches.join(", ")}</dd>
          </div>
        )}
      </dl>

      {talent.bio && (
        <p className="mt-8 whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">
          {talent.bio}
        </p>
      )}

      <TalentMedia talent={talent} name={name} />

      <section className="mt-10 rounded-2xl border border-border bg-card p-6">
        <h2 className="text-lg font-semibold text-foreground">
          Work with {name} on {project.name}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Verified companies can invite {name} to a brand collab or casting call
          and message them after unlocking a chat.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href={{
              pathname: "/auth/sign-in",
              query: { next: `/company/talent/${talent.id}` },
            }}
            className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
          >
            Invite {name}
          </Link>
          <Link
            href={"/companies" as Route}
            className="inline-flex h-11 items-center rounded-full border border-border-strong px-6 text-sm font-semibold text-foreground"
          >
            How hiring works
          </Link>
        </div>
      </section>
    </div>
  );
}
