"use client";

/**
 * Portfolio and past-brand links: the owner adds and removes them; a company
 * sees them as "Portfolio links" (URLs stay hidden until it unlocks a chat).
 */
import { useId, useState } from "react";
import { Section } from "@/components/common/page-parts";
import { SocialPlatformIcon } from "@/components/common/social-icon";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ExternalLink, Lock, Plus, Trash2 } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Pill } from "@/components/ui/status-badge";
import { errorMessage, isApiError } from "@/lib/api/errors";
import type { TalentLink, TalentLinkKind } from "@/lib/api/types";
import { linkProblem } from "@/lib/profile-links";
import { safeHref } from "@/lib/safe-href";
import { detectSocialPlatform, isSocialLink } from "@/lib/social-links";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { useTalentLinks } from "@/services/talent-me";

const TYPE_LABEL: Record<TalentLink["type"], string> = {
  PDF: "PDF",
  SHOWREEL: "Showreel",
  PORTFOLIO: "Portfolio",
};
const LIMIT = 10;

export function LinksEditor({
  kind,
  links,
  excludeSocial = false,
}: {
  kind: TalentLinkKind;
  links: TalentLink[];
  /** When true for PORTFOLIO, hides recognized social links shown in the Social channels card. */
  excludeSocial?: boolean;
}) {
  const id = useId();
  const { add, remove } = useTalentLinks();
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<TalentLink | null>(null);
  const allOfKind = links.filter((l) => l.kind === kind);
  const visible =
    excludeSocial && kind === "PORTFOLIO"
      ? allOfKind.filter((l) => !isSocialLink(l.url, l.label))
      : allOfKind;
  const brand = kind === "PAST_BRAND";
  const full = allOfKind.length >= LIMIT;
  const form = useFieldErrors(
    {
      url: {
        label: "Link",
        required: true,
        rules: [(v: string) => linkProblem(v) ?? undefined],
      },
      label: { label: "Brand or campaign name", required: brand },
    },
    { url, label: brand ? label : "" },
  );

  return (
    <Section
      title={brand ? "Past brand links" : "Portfolio & media links"}
      description={
        brand
          ? "Campaigns you have done for brands."
          : "Website, Drive folder, PDF deck, or reel links. Revealed to companies on unlock."
      }
      bodyClassName="p-3.5"
    >
      {visible.length > 0 ? (
        <ul className="mb-3 divide-y divide-border/80 rounded-lg border border-border/80 text-xs">
          {visible.map((link) => {
            const platform = detectSocialPlatform(link.url, link.label);
            return (
              <li
                key={link.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {platform !== "OTHER" && (
                    <SocialPlatformIcon platform={platform} bare />
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {link.label}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {link.url}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Pill>{TYPE_LABEL[link.type]}</Pill>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remove ${link.label}`}
                    onClick={() => setRemoving(link)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mb-2.5 text-xs text-muted-foreground">No links yet.</p>
      )}
      {full ? (
        <p className="text-xs text-muted-foreground">
          You can add up to {LIMIT} links.
        </p>
      ) : (
        <form
          className="space-y-1.5"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault();
            const value = url.trim();
            setError(null);
            if (!form.validate()) return;
            try {
              await add.mutateAsync({
                kind,
                url: value,
                ...(label.trim() ? { label: label.trim() } : {}),
              });
              setUrl("");
              setLabel("");
              form.reset();
            } catch (e) {
              if (!(isApiError(e) && form.setServerErrors(e.fieldErrors)))
                setError(errorMessage(e));
            }
          }}
        >
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
            {brand && (
              <Input
                id={`${id}-label`}
                aria-label="Brand or campaign"
                placeholder="Brand / campaign"
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                onBlur={() => form.touch("label")}
                aria-required
                error={form.errors.label}
                className="sm:w-40"
              />
            )}
            <Input
              id={`${id}-url`}
              aria-label="Link URL"
              type="url"
              inputMode="url"
              placeholder="https://..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onBlur={() => form.touch("url")}
              aria-required
              error={form.errors.url}
              className="flex-1"
            />
            <Button
              type="submit"
              size="sm"
              variant="outline"
              disabled={add.isPending}
              className="shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Add
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-[11px] text-destructive">
              {error}
            </p>
          )}
        </form>
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.label ?? "this link"}?`}
        description="Companies will no longer see it."
        confirmLabel="Remove"
        destructive
        loading={remove.isPending}
        onConfirm={async () => {
          if (removing) await remove.mutateAsync(removing.id);
          setRemoving(null);
        }}
      />
    </Section>
  );
}

/** Company view: type, label and an open button; locked until unlocked. */
export function LinksList({ links }: { links: TalentLink[] }) {
  if (links.length === 0) return null;
  return (
    <ul className="divide-y divide-border/70 text-sm">
      {links.map((link) => {
        const href = link.url ? safeHref(link.url) : null;
        const platform = detectSocialPlatform(link.url, link.label);
        return (
          <li
            key={link.id}
            className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {platform !== "OTHER" && (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-surface-raised">
                  <SocialPlatformIcon platform={platform} bare />
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {link.label}
                </p>
                <p className="text-xs text-muted-foreground">
                  {link.kind === "PAST_BRAND"
                    ? "Past brand"
                    : TYPE_LABEL[link.type]}
                </p>
              </div>
            </div>
            {href ? (
              <Button size="sm" variant="outline" asChild>
                <a href={href} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Open
                </a>
              </Button>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-surface-raised px-2.5 py-1 text-xs font-medium text-muted-foreground">
                <Lock className="h-3 w-3" aria-hidden /> Unlock to open
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
