import type { Route } from "next";
import Link from "next/link";
import type { ListingType } from "@/lib/api/types";
import { getPublicListingIndex } from "@/lib/server/public-api";

export async function ListingShareLinks({
  type,
  after,
}: {
  type: ListingType;
  after?: string;
}) {
  const page = await getPublicListingIndex({ type, after, limit: 4 });
  if (!page?.items.length) return null;

  return (
    <section className="mx-auto w-full max-w-[1200px] px-6 py-10 sm:px-8 lg:px-12">
      <h2 className="font-display text-xl font-bold text-foreground">
        {type === "CASTING"
          ? "Browse casting calls"
          : "Browse brand collaborations"}
      </h2>
      <ul className="mt-3 space-y-2 text-sm">
        {page.items.map(({ slug, title }) => (
          <li key={slug}>
            <Link
              href={`/l/${slug}` as Route}
              className="text-accent-text underline underline-offset-4"
            >
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
