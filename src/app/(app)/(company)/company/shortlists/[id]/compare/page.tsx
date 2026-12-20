"use client";

/** Compare up to four shortlisted talent side by side (WC-11). */
import { useQueries } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageTitle, Section } from "@/components/common/page-parts";
import { VerifiedTick } from "@/components/common/verified-tick";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "@/components/ui/icons";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { QueryState } from "@/components/ui/query-state";
import { Pill } from "@/components/ui/status-badge";
import { api, seg } from "@/lib/api/client";
import { keys } from "@/lib/api/keys";
import type { TalentProfile } from "@/lib/api/types";
import { formatCount, formatPaise } from "@/lib/format";
import { RATE_CARD_FORM } from "@/lib/rate-card";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { useShortlist } from "@/services/talent";

const MAX = 4;

export default function CompareShortlistPage() {
  const { id } = useParams<{ id: string }>();
  const list = useShortlist(id);
  const look = catalogLookups(useCatalog().data);
  const ids = (list.data?.items ?? [])
    .filter((item) => item.profile)
    .slice(0, MAX)
    .map((item) => item.talentId);
  // The company view carries the match with the newest live post.
  const profiles = useQueries({
    queries: ids.map((talentId) => ({
      queryKey: keys.talent.profile(talentId),
      queryFn: () => api.get<TalentProfile>(`/talent/${seg(talentId)}`),
    })),
  });
  const talent = profiles
    .map((q) => q.data)
    .filter((p): p is TalentProfile => Boolean(p));

  const engagement = (p: TalentProfile) => {
    const rates = p.social
      .map((s) => s.engagementRate)
      .filter((r): r is number => r !== null);
    return rates.length ? `${Math.max(...rates)}%` : "—";
  };
  const rows: {
    label: string;
    value: (p: TalentProfile) => React.ReactNode;
  }[] = [
    {
      label: "Match",
      value: (p) =>
        p.matchPercent != null ? (
          <Pill tone="brand">{p.matchPercent}% match</Pill>
        ) : (
          "—"
        ),
    },
    {
      label: "Followers",
      value: (p) => (
        <span className="font-medium tabular-nums">
          {formatCount(p.followersTotal)}
        </span>
      ),
    },
    {
      label: "Engagement",
      value: (p) => (
        <span className="font-medium tabular-nums">{engagement(p)}</span>
      ),
    },
    {
      label: "Rate card",
      value: (p) =>
        p.creator?.rateCard.length ? (
          <ul className="space-y-1 text-xs">
            {p.creator.rateCard.map((r) => (
              <li
                key={r.deliverable}
                className="flex items-center justify-between gap-2 rounded bg-surface-raised/60 px-2 py-1"
              >
                <span className="text-muted-foreground">
                  {RATE_CARD_FORM.find((f) => f.kind === r.deliverable)
                    ?.label ?? r.deliverable}
                </span>
                <span className="font-medium tabular-nums">
                  {formatPaise(r.pricePaise)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          "—"
        ),
    },
    {
      label: "Day rate",
      value: (p) => (
        <span className="tabular-nums">{formatPaise(p.dayRatePaise)}</span>
      ),
    },
    { label: "City", value: (p) => look.city(p.cityId) },
    {
      label: "Languages",
      value: (p) => p.languageCodes.map(look.language).join(", ") || "—",
    },
    {
      label: "Verified",
      value: (p) =>
        p.kycVerified ? <Pill tone="success">ID verified</Pill> : "No",
    },
  ];

  return (
    <div className="space-y-4">
      <QueryState query={list}>
        {(data) => (
          <>
            <PageTitle
              title={`Compare: ${data.name}`}
              description={
                data.items.length > MAX
                  ? `Showing the first ${MAX} of ${data.items.length} talent side by side.`
                  : "Side-by-side comparison of reach, rates, and verification."
              }
              actions={
                <Button size="sm" variant="outline" asChild>
                  <Link href={`/company/shortlists/${id}` as Route}>
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                    Back to shortlist
                  </Link>
                </Button>
              }
            />
            {ids.length === 0 ? (
              <Section>
                <p className="text-sm text-muted-foreground">
                  This shortlist has no visible talent yet.
                </p>
              </Section>
            ) : profiles.some((q) => q.isLoading) ? (
              <Section>
                <p className="text-sm text-muted-foreground">
                  Loading profiles…
                </p>
              </Section>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full min-w-[42rem] text-sm">
                  <caption className="sr-only">
                    Shortlisted talent compared
                  </caption>
                  <thead>
                    <tr className="border-b border-border bg-surface-raised/60">
                      <th
                        scope="col"
                        className="w-36 p-3.5 text-left text-xs font-medium text-muted-foreground"
                      >
                        Attribute
                      </th>
                      {talent.map((p) => {
                        const name = p.stageName || p.displayName;
                        return (
                          <th
                            key={p.id}
                            scope="col"
                            className="p-3.5 text-left"
                          >
                            <Link
                              href={`/company/talent/${p.id}` as Route}
                              className="flex items-center gap-2.5 font-semibold hover:underline"
                            >
                              {p.profilePhoto?.url ? (
                                <MediaPreview
                                  media={p.profilePhoto}
                                  variant="w320"
                                  className="h-9 w-9 shrink-0 rounded-full"
                                />
                              ) : (
                                <NameAvatar name={name} size="sm" />
                              )}
                              <span className="inline-flex min-w-0 items-center gap-1">
                                <span className="truncate">{name}</span>
                                {p.kycVerified && <VerifiedTick />}
                              </span>
                            </Link>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr
                        key={row.label}
                        className="border-b border-border/70 transition-colors last:border-0 hover:bg-hover/40"
                      >
                        <th
                          scope="row"
                          className="p-3.5 text-left text-xs font-medium text-muted-foreground"
                        >
                          {row.label}
                        </th>
                        {talent.map((p) => (
                          <td key={p.id} className="p-3.5 align-top">
                            {row.value(p)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}
